import type { VercelRequest, VercelResponse } from '@vercel/node';

import { isAccountLocked, recordAuthAttempt, LOCKOUT_MESSAGE } from '../_lib/lockout';
import { signInSchema } from '../_lib/schemas';
import { supabaseAdmin } from '../_lib/supabase';

/**
 * POST /api/auth/sign-in
 *
 * Authenticates a user with email and password.
 * - Validates credentials against Zod schema
 * - Checks account lockout before attempting auth
 * - Records auth attempt (success or failure) for lockout tracking
 * - Returns generic error on failure (no field-specific hints)
 * - Sets secure session cookie on success
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Validate request body
  const parsed = signInSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Validation failed',
      issues: parsed.error.issues.map((i) => ({
        field: i.path.join('.'),
        message: i.message,
      })),
    });
  }

  const { email, password } = parsed.data;
  const ipAddress =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ??
    req.socket?.remoteAddress ??
    undefined;

  // Check account lockout before attempting authentication
  const locked = await isAccountLocked(email);
  if (locked) {
    return res.status(423).json({ error: LOCKOUT_MESSAGE });
  }

  // Attempt authentication via Supabase Auth
  const { data, error } = await supabaseAdmin.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session) {
    // Record failed attempt
    await recordAuthAttempt(email, false, ipAddress);

    // Return generic error message (Requirement 1.4: no field-specific hints)
    return res.status(401).json({
      error: 'The email or password is incorrect.',
    });
  }

  // Record successful attempt (resets lockout counter)
  await recordAuthAttempt(email, true, ipAddress);

  // Set secure session cookie (Requirement 1.6: HttpOnly, SameSite=Lax, Secure)
  const { access_token, refresh_token, expires_at } = data.session;

  // expires_at is a Unix timestamp in seconds
  const sessionExpiry = new Date(expires_at! * 1000).toUTCString();
  const refreshExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toUTCString();

  res.setHeader('Set-Cookie', [
    `session=${access_token}; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=${sessionExpiry}`,
    `refresh_token=${refresh_token}; HttpOnly; Secure; SameSite=Lax; Path=/api/auth/refresh; Expires=${refreshExpiry}`,
  ]);

  return res.status(200).json({
    user: {
      id: data.user.id,
      email: data.user.email,
    },
    session: {
      access_token,
      refresh_token,
      expires_at: expires_at,
    },
  });
}
