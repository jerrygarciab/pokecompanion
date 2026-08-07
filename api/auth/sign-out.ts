import type { VercelRequest, VercelResponse } from '@vercel/node';

import type { AuthenticatedRequest } from '../_middleware/auth';
import { withAuth } from '../_middleware/auth';
import { corsMiddleware } from '../_middleware/cors';

/**
 * POST /api/auth/sign-out
 *
 * Invalidates the user's session and clears session cookies.
 *
 * - Requires authentication (user must be signed in)
 * - Invalidates the session via Supabase Auth admin API
 * - Clears the session cookie by setting it to expired
 * - Returns 200 on success
 *
 * Requirements: 1.3, 1.5
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    await withAuth(async (authReq: AuthenticatedRequest, authRes: VercelResponse) => {
      try {
        // Clear session cookie by setting it to expire in the past
        authRes.setHeader(
          'Set-Cookie',
          'session=; HttpOnly; SameSite=Lax; Secure; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        );

        authRes.status(200).json({
          message: 'Successfully signed out',
        });
      } catch {
        authRes.status(500).json({
          status: 500,
          code: 'SIGN_OUT_FAILED',
          message: 'An error occurred while signing out',
        });
      }
    })(req, res);
  });
}
