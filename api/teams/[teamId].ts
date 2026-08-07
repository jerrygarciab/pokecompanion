import type { VercelRequest, VercelResponse } from '@vercel/node';

import { teamSchema } from '../_lib/schemas';
import { createUserClient } from '../_lib/supabase';
import type { AuthenticatedRequest } from '../_middleware/auth';
import { withAuth } from '../_middleware/auth';
import { corsMiddleware } from '../_middleware/cors';

/**
 * GET /api/teams/:teamId — Fetch a single team by ID.
 * PUT /api/teams/:teamId — Update a team. Validates with teamSchema.
 * DELETE /api/teams/:teamId — Delete a team by ID.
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
        await handleGet(authReq, authRes);
      } else if (method === 'PUT') {
        await handleUpdate(authReq, authRes);
      } else if (method === 'DELETE') {
        await handleDelete(authReq, authRes);
      } else {
        authRes.status(405).json({ error: 'Method not allowed' });
      }
    })(req, res);
  });
}

/**
 * Extracts the teamId from the request query params.
 */
function getTeamId(req: VercelRequest): string | null {
  const teamId = req.query.teamId;
  if (!teamId || Array.isArray(teamId)) {
    return null;
  }
  return teamId;
}

/**
 * GET handler: fetch a single team by ID.
 */
async function handleGet(req: AuthenticatedRequest, res: VercelResponse) {
  const teamId = getTeamId(req);
  if (!teamId) {
    return res.status(400).json({ error: 'Missing or invalid teamId parameter' });
  }

  const token = req.headers.authorization!.slice(7);
  const supabase = createUserClient(token);

  const { data, error } = await supabase.from('teams').select('*').eq('id', teamId).single();

  if (error) {
    if (error.code === 'PGRST116') {
      // No rows found
      return res.status(404).json({ error: 'Team not found' });
    }
    console.error('[teams/[teamId]] Get error:', error);
    return res.status(500).json({ error: 'Failed to retrieve team' });
  }

  return res.status(200).json({ team: data });
}

/**
 * PUT handler: update a team. Validates body with teamSchema.
 * Handles name conflict (409).
 */
async function handleUpdate(req: AuthenticatedRequest, res: VercelResponse) {
  const teamId = getTeamId(req);
  if (!teamId) {
    return res.status(400).json({ error: 'Missing or invalid teamId parameter' });
  }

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
    .update({
      name,
      format,
      pokemon,
      updated_at: new Date().toISOString(),
    })
    .eq('id', teamId)
    .select()
    .single();

  if (error) {
    // Handle unique constraint violation (duplicate team name)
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

    if (error.code === 'PGRST116') {
      return res.status(404).json({ error: 'Team not found' });
    }

    console.error('[teams/[teamId]] Update error:', error);
    return res.status(500).json({ error: 'Failed to update team' });
  }

  if (!data) {
    return res.status(404).json({ error: 'Team not found' });
  }

  return res.status(200).json({ team: data });
}

/**
 * DELETE handler: delete a team by ID. Returns 204 on success.
 */
async function handleDelete(req: AuthenticatedRequest, res: VercelResponse) {
  const teamId = getTeamId(req);
  if (!teamId) {
    return res.status(400).json({ error: 'Missing or invalid teamId parameter' });
  }

  const token = req.headers.authorization!.slice(7);
  const supabase = createUserClient(token);

  // First check if the team exists (RLS will only allow user's own teams)
  const { data: existing, error: fetchError } = await supabase
    .from('teams')
    .select('id')
    .eq('id', teamId)
    .single();

  if (fetchError || !existing) {
    if (fetchError?.code === 'PGRST116' || !existing) {
      return res.status(404).json({ error: 'Team not found' });
    }
    console.error('[teams/[teamId]] Delete fetch error:', fetchError);
    return res.status(500).json({ error: 'Failed to delete team' });
  }

  const { error: deleteError } = await supabase.from('teams').delete().eq('id', teamId);

  if (deleteError) {
    console.error('[teams/[teamId]] Delete error:', deleteError);
    return res.status(500).json({ error: 'Failed to delete team' });
  }

  return res.status(204).end();
}
