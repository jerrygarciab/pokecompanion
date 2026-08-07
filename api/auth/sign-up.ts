import type { VercelRequest, VercelResponse } from '@vercel/node';

import { features } from '../_lib/features';
import { signInSchema } from '../_lib/schemas';
import { supabaseAdmin } from '../_lib/supabase';
import { corsMiddleware } from '../_middleware/cors';
import { validateMiddleware } from '../_middleware/validate';

/**
 * POST /api/auth/sign-up
 *
 * Creates a new user account via Supabase Auth and an initial profile record.
 * Respects `allowSignups` and `maxUsersAllowed` feature flags.
 */
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  // Run CORS middleware
  let corsHandled = false;
  await corsMiddleware(req, res, async () => {
    corsHandled = true;
  });
  if (!corsHandled) return;

  // Only allow POST requests
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // Check if sign-ups are enabled
  if (!features.allowSignups) {
    res.status(403).json({ error: 'Sign-ups are currently disabled' });
    return;
  }

  // Check current user count against maxUsersAllowed
  const { count, error: countError } = await supabaseAdmin
    .from('profiles')
    .select('*', { count: 'exact', head: true });

  if (countError) {
    res.status(500).json({ error: 'Unable to verify user capacity' });
    return;
  }

  if ((count ?? 0) >= features.maxUsersAllowed) {
    res.status(403).json({ error: 'Maximum user limit reached' });
    return;
  }

  // Run validation middleware
  let validationPassed = false;
  await validateMiddleware(signInSchema)(req, res, async () => {
    validationPassed = true;
  });
  if (!validationPassed) return;

  // Extract validated credentials
  const { email, password } = req.body as { email: string; password: string };

  // Create user via Supabase Auth
  const { data: authData, error: signUpError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: !features.requireEmailVerification,
  });

  if (signUpError) {
    // Handle duplicate email or other auth errors
    if (
      signUpError.message?.toLowerCase().includes('already') ||
      signUpError.message?.toLowerCase().includes('duplicate')
    ) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }
    res.status(400).json({ error: 'Unable to create account' });
    return;
  }

  const user = authData.user;

  // Create initial profile record
  const { error: profileError } = await supabaseAdmin.from('profiles').insert({
    id: user.id,
    display_name: email.split('@')[0],
    default_format: 'casual',
    theme: 'system',
  });

  if (profileError) {
    // If profile creation fails, clean up the auth user
    await supabaseAdmin.auth.admin.deleteUser(user.id);
    res.status(500).json({ error: 'Unable to create user profile' });
    return;
  }

  // Return success with user data
  res.status(201).json({
    user: {
      id: user.id,
      email: user.email,
      created_at: user.created_at,
    },
    message: 'Account created successfully',
  });
}
