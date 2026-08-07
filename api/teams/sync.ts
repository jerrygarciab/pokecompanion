import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';

import { teamSchema } from '../_lib/schemas';
import { createUserClient } from '../_lib/supabase';
import type { AuthenticatedRequest } from '../_middleware/auth';
import { withAuth } from '../_middleware/auth';
import { corsMiddleware } from '../_middleware/cors';

import {
  resolveSyncMutation,
  resolveSyncBatch,
  SyncMutationPayload,
  ServerRecord,
  SyncResolutionResult,
} from './sync-resolution';

// Re-export pure resolution logic for tests
export {
  resolveSyncMutation,
  resolveSyncBatch,
  SyncMutationPayload,
  ServerRecord,
  SyncResolutionResult,
};

/**
 * POST /api/teams/sync — Accept a batch of offline mutations and apply
 * last-write-wins conflict resolution.
 *
 * Each mutation carries a `timestamp` (Unix ms) representing when the mutation
 * was created client-side. For updates, this is compared against the server's
 * `updated_at` to decide whether to apply (client newer) or skip (server newer).
 *
 * Requirements: 6.6, 11.5, 11.7
 */

// Schema for a single sync mutation
const syncMutationSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['create', 'update', 'delete']),
  teamId: z.string().min(1),
  payload: z.record(z.unknown()),
  timestamp: z.number().int().positive(),
});

// Schema for the full sync request body
const syncRequestSchema = z.object({
  mutations: z.array(syncMutationSchema).min(1).max(100),
});

export type SyncMutation = z.infer<typeof syncMutationSchema>;

interface SyncResult {
  mutationId: string;
  status: 'applied' | 'conflict' | 'skipped';
  reason?: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    await withAuth(async (authReq: AuthenticatedRequest, authRes: VercelResponse) => {
      if (authReq.method !== 'POST') {
        authRes.status(405).json({ error: 'Method not allowed' });
        return;
      }

      // Validate request body
      const parsed = syncRequestSchema.safeParse(authReq.body);
      if (!parsed.success) {
        authRes.status(400).json({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Request body failed validation',
          details: parsed.error.issues.map((i) => ({
            field: i.path.join('.'),
            message: i.message,
          })),
        });
        return;
      }

      const { mutations } = parsed.data;
      const token = authReq.headers.authorization!.slice(7);
      const supabase = createUserClient(token);

      const results: SyncResult[] = [];

      // Process mutations in FIFO order
      for (const mutation of mutations) {
        const result = await processMutation(mutation, authReq.user.id, supabase);
        results.push(result);
      }

      authRes.status(200).json({ results });
    })(req, res);
  });
}

/**
 * Process a single sync mutation, applying last-write-wins strategy.
 */
async function processMutation(
  mutation: SyncMutation,
  userId: string,
  supabase: ReturnType<typeof createUserClient>,
): Promise<SyncResult> {
  switch (mutation.type) {
    case 'create':
      return handleCreate(mutation, userId, supabase);
    case 'update':
      return handleUpdate(mutation, userId, supabase);
    case 'delete':
      return handleDelete(mutation, supabase);
    default:
      return {
        mutationId: mutation.id,
        status: 'skipped',
        reason: 'Unknown mutation type',
      };
  }
}

/**
 * Create: Insert a new team. If a name conflict occurs, report conflict.
 */
async function handleCreate(
  mutation: SyncMutation,
  userId: string,
  supabase: ReturnType<typeof createUserClient>,
): Promise<SyncResult> {
  // Validate the payload against teamSchema
  const parsed = teamSchema.safeParse(mutation.payload);
  if (!parsed.success) {
    return {
      mutationId: mutation.id,
      status: 'skipped',
      reason: 'Invalid team payload',
    };
  }

  const { name, format, pokemon } = parsed.data;

  const { error } = await supabase.from('teams').insert({
    id: mutation.teamId,
    user_id: userId,
    name,
    format,
    pokemon,
    created_at: new Date(mutation.timestamp).toISOString(),
    updated_at: new Date(mutation.timestamp).toISOString(),
  });

  if (error) {
    // Handle unique constraint violation (duplicate team name)
    if (
      error.code === '23505' ||
      error.message?.toLowerCase().includes('unique') ||
      error.message?.toLowerCase().includes('duplicate')
    ) {
      return {
        mutationId: mutation.id,
        status: 'conflict',
        reason: `A team with the name "${name}" already exists`,
      };
    }

    console.error('[teams/sync] Create error:', error);
    return {
      mutationId: mutation.id,
      status: 'skipped',
      reason: 'Database error during creation',
    };
  }

  return { mutationId: mutation.id, status: 'applied' };
}

/**
 * Update: Compare mutation timestamp with server's updated_at.
 * If mutation is newer → apply. If server is newer → skip (server wins).
 */
async function handleUpdate(
  mutation: SyncMutation,
  userId: string,
  supabase: ReturnType<typeof createUserClient>,
): Promise<SyncResult> {
  // Validate the payload against teamSchema
  const parsed = teamSchema.safeParse(mutation.payload);
  if (!parsed.success) {
    return {
      mutationId: mutation.id,
      status: 'skipped',
      reason: 'Invalid team payload',
    };
  }

  // Fetch current server state to compare timestamps
  const { data: existing, error: fetchError } = await supabase
    .from('teams')
    .select('updated_at')
    .eq('id', mutation.teamId)
    .single();

  if (fetchError || !existing) {
    return {
      mutationId: mutation.id,
      status: 'skipped',
      reason: 'Team not found on server',
    };
  }

  const serverTimestamp = new Date(existing.updated_at).getTime();
  const clientTimestamp = mutation.timestamp;

  // Last-write-wins: only apply if client mutation is newer
  if (clientTimestamp <= serverTimestamp) {
    return {
      mutationId: mutation.id,
      status: 'skipped',
      reason: 'Server version is newer (last-write-wins)',
    };
  }

  const { name, format, pokemon } = parsed.data;

  const { error: updateError } = await supabase
    .from('teams')
    .update({
      name,
      format,
      pokemon,
      updated_at: new Date(clientTimestamp).toISOString(),
    })
    .eq('id', mutation.teamId);

  if (updateError) {
    if (
      updateError.code === '23505' ||
      updateError.message?.toLowerCase().includes('unique') ||
      updateError.message?.toLowerCase().includes('duplicate')
    ) {
      return {
        mutationId: mutation.id,
        status: 'conflict',
        reason: `A team with the name "${name}" already exists`,
      };
    }

    console.error('[teams/sync] Update error:', updateError);
    return {
      mutationId: mutation.id,
      status: 'skipped',
      reason: 'Database error during update',
    };
  }

  return { mutationId: mutation.id, status: 'applied' };
}

/**
 * Delete: Remove the team from the database.
 */
async function handleDelete(
  mutation: SyncMutation,
  supabase: ReturnType<typeof createUserClient>,
): Promise<SyncResult> {
  const { error } = await supabase.from('teams').delete().eq('id', mutation.teamId);

  if (error) {
    console.error('[teams/sync] Delete error:', error);
    return {
      mutationId: mutation.id,
      status: 'skipped',
      reason: 'Database error during deletion',
    };
  }

  return { mutationId: mutation.id, status: 'applied' };
}
