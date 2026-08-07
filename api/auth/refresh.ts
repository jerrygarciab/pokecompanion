import type { VercelRequest, VercelResponse } from '@vercel/node';

import { supabaseAdmin } from '../_lib/supabase';
import { corsMiddleware } from '../_middleware/cors';

/**
 * POST /api/auth/refresh
 *
 * Refreshes an expired session token using a refresh token.
 *
 * - Extracts refresh token from request body or session cookie
 * - Calls supabaseAdmin.auth.refreshSession with the refresh token
 * - On success: sets new session cookie and returns new session data
 * - On failure: returns 401 with error
 *
 * Requirements: 1.3, 1.5
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    // Extract refresh token from body or cookie
    let refreshToken: string | undefined;

    // Try request body first
    if (req.body && typeof req.body.refresh_token === 'string') {
      refreshToken = req.body.refresh_token;
    }

    // Fall back to cookie
    if (!refreshToken) {
      const cookies = req.headers.cookie;
      if (cookies) {
        const match = cookies.match(/(?:^|;\s*)refresh_token=([^;]*)/);
        if (match) {
          refreshToken = decodeURIComponent(match[1]);
        }
      }
    }

    if (!refreshToken) {
      res.status(401).json({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Missing refresh token',
      });
      return;
    }

    try {
      const { data, error } = await supabaseAdmin.auth.refreshSession({
        refresh_token: refreshToken,
      });

      if (error || !data.session || !data.user) {
        res.status(401).json({
          status: 401,
          code: 'SESSION_EXPIRED',
          message: 'Unable to refresh session. Please sign in again.',
        });
        return;
      }

      // Set new secure session cookie (Requirement 1.6)
      const sessionToken = data.session.access_token;
      const expiresAt = new Date(data.session.expires_at! * 1000);

      res.setHeader(
        'Set-Cookie',
        `session=${sessionToken}; HttpOnly; SameSite=Lax; Secure; Path=/; Expires=${expiresAt.toUTCString()}`,
      );

      // Return new session data
      res.status(200).json({
        user: {
          id: data.user.id,
          email: data.user.email,
        },
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: data.session.expires_at,
        },
      });
    } catch {
      res.status(401).json({
        status: 401,
        code: 'SESSION_EXPIRED',
        message: 'Unable to refresh session. Please sign in again.',
      });
    }
  });
}
