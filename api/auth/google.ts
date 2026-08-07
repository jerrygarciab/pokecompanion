import type { VercelRequest, VercelResponse } from '@vercel/node';

import { supabaseAdmin } from '../_lib/supabase';
import { corsMiddleware } from '../_middleware/cors';

/**
 * Google OAuth route.
 *
 * Two scenarios:
 * 1. Initiate OAuth (no `code` param): Returns the Supabase OAuth URL for Google sign-in.
 * 2. Handle callback (with `code` param): Exchanges the auth code for a session,
 *    creates a profile if it's a new user, sets a secure session cookie, and returns user data.
 *
 * Requirements: 1.2 — Google OAuth authentication with session token issuance within 5 seconds.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    // Extract `code` from query params (GET) or body (POST)
    const code = (req.query.code as string | undefined) || (req.body?.code as string | undefined);

    if (!code) {
      // Scenario 1: Initiate OAuth — return Google sign-in URL
      await handleInitiateOAuth(req, res);
    } else {
      // Scenario 2: Handle callback — exchange code for session
      await handleOAuthCallback(code, res);
    }
  });
}

/**
 * Initiates Google OAuth by generating the Supabase OAuth URL.
 */
async function handleInitiateOAuth(req: VercelRequest, res: VercelResponse): Promise<void> {
  const redirectTo =
    (req.query.redirectTo as string | undefined) ||
    (req.body?.redirectTo as string | undefined) ||
    process.env.OAUTH_REDIRECT_URL ||
    `${process.env.ALLOWED_ORIGIN}/api/auth/google`;

  const { data, error } = await supabaseAdmin.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
    },
  });

  if (error || !data.url) {
    res.status(500).json({ error: 'Failed to initiate Google OAuth' });
    return;
  }

  res.status(200).json({ url: data.url });
}

/**
 * Handles the OAuth callback by exchanging the authorization code for a session.
 * Creates a profile record for new users and sets a secure session cookie.
 */
async function handleOAuthCallback(code: string, res: VercelResponse): Promise<void> {
  const { data, error } = await supabaseAdmin.auth.exchangeCodeForSession(code);

  if (error || !data.session || !data.user) {
    res.status(401).json({ error: 'OAuth authentication failed' });
    return;
  }

  const { session, user } = data;

  // Create profile if this is a new user (upsert to handle race conditions)
  await supabaseAdmin.from('profiles').upsert(
    {
      id: user.id,
      display_name:
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Trainer',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id', ignoreDuplicates: true },
  );

  // Set secure session cookie (HttpOnly, SameSite, Secure)
  const isProduction = process.env.NODE_ENV === 'production';
  const cookieOptions = [
    `access_token=${session.access_token}`,
    'HttpOnly',
    'SameSite=Lax',
    isProduction ? 'Secure' : '',
    'Path=/',
    `Max-Age=${session.expires_in || 604800}`, // default 7 days
  ]
    .filter(Boolean)
    .join('; ');

  res.setHeader('Set-Cookie', cookieOptions);

  res.status(200).json({
    user: {
      id: user.id,
      email: user.email,
      displayName:
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split('@')[0] ||
        'Trainer',
    },
    session: {
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresIn: session.expires_in,
      expiresAt: session.expires_at,
    },
  });
}
