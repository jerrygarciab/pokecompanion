import type { VercelRequest, VercelResponse } from '@vercel/node';

import { teamSchema } from '../_lib/schemas';
import { createUserClient } from '../_lib/supabase';
import type { AuthenticatedRequest } from '../_middleware/auth';
import { withAuth } from '../_middleware/auth';
import { corsMiddleware } from '../_middleware/cors';

/**
 * GET /api/teams — List user's teams (max 50), ordered by updated_at desc.
 * POST /api/teams — Create a new team.
 *
 * All routes require authentication. Uses the user's access token to create a
 * user-scoped Supabase client that enforces RLS.
 *
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.8
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    await withAuth(async (authReq: AuthenticatedRequest, authRes: VercelResponse) => {
      const method = authReq.method;

      if (method === 'GET') {
        await handleList(authReq, authRes);
      } else if (method === 'POST') {
        await handleCreate(authReq, authRes);
      } else {
        authRes.status(405).json({ error: 'Method not allowed' });
      }
    })(req, res);
  });
}

/**
 * GET handler: list up to 50 teams for the authenticated user.
 */
async function handleList(req: AuthenticatedRequest, res: VercelResponse) {
  const token = req.headers.authorization!.slice(7);
  const supabase = createUserClient(token);

  const { data, error } = await supabase
    .from('teams')
    .select('id, name, format, pokemon, is_shared, created_at, updated_at')
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('[teams/index] List error:', error);
    return res.status(500).json({ error: 'Failed to retrieve teams' });
  }

  return res.status(200).json({ teams: data });
}

/**
 * POST handler: create a new team. Validates body with teamSchema.
 * Handles unique constraint violation (409) for duplicate team name per user.
 */
async function handleCreate(req: AuthenticatedRequest, res: VercelResponse) {
  // Validate request body
  const parsed = teamSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request body failed validation',
      details: parsed.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  const { name, format, pokemon } = parsed.data;
  const token = req.headers.authorization!.slice(7);
  const supabase = createUserClient(token);

  const { data, error } = await supabase
    .from('teams')
    .insert({
      user_id: req.user.id,
      name,
      format,
      pokemon,
    })
    .select()
    .single();

  if (error) {
    // Handle unique constraint violation (duplicate team name per user)
    if (
      error.code === '23505' ||
      error.message?.toLowerCase().includes('unique') ||
      error.message?.toLowerCase().includes('duplicate')
    ) {
      return res.status(409).json({
        status: 409,
        code: 'CONFLICT',
        message: `A team with the name "${name}" already exists. Please choose a different name.`,
      });
    }

    console.error('[teams/index] Create error:', error);
    return res.status(500).json({ error: 'Failed to create team' });
  }

  return res.status(201).json({ team: data });
}
