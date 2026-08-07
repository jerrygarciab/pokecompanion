import type { User } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

import { supabaseAdmin } from '../_lib/supabase';

/**
 * Authenticated request type — extends VercelRequest with the verified user.
 */
export interface AuthenticatedRequest extends VercelRequest {
  user: User;
}

/**
 * Extracts the Bearer token from the Authorization header.
 * Returns null if the header is missing or malformed.
 */
function extractBearerToken(req: VercelRequest): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7);
}

/**
 * Auth middleware: extracts JWT from Authorization header,
 * verifies via Supabase getUser(), attaches user to request context.
 * Returns 401 on failure.
 */
export async function authMiddleware(
  req: VercelRequest,
  res: VercelResponse,
  next: () => Promise<void>,
): Promise<void> {
  const token = extractBearerToken(req);

  if (!token) {
    res.status(401).json({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Missing or invalid authorization token',
    });
    return;
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data.user) {
    res.status(401).json({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Missing or invalid authorization token',
    });
    return;
  }

  // Attach user to request for downstream handlers
  (req as AuthenticatedRequest).user = data.user;
  await next();
}

/**
 * Higher-order function that wraps a route handler, enforcing authentication.
 * If the token is invalid or missing, a 401 response is returned immediately.
 * Otherwise, the handler receives an AuthenticatedRequest with the verified user.
 */
export function withAuth(
  handler: (req: AuthenticatedRequest, res: VercelResponse) => Promise<void>,
) {
  return async (req: VercelRequest, res: VercelResponse): Promise<void> => {
    const token = extractBearerToken(req);

    if (!token) {
      res.status(401).json({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Missing or invalid authorization token',
      });
      return;
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !data.user) {
      res.status(401).json({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Missing or invalid authorization token',
      });
      return;
    }

    (req as AuthenticatedRequest).user = data.user;
    await handler(req as AuthenticatedRequest, res);
  };
}
