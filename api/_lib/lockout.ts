/**
 * Account lockout logic for brute-force protection.
 *
 * Tracks consecutive failed authentication attempts and locks accounts
 * after 5 failures within a 15-minute window.
 *
 * Uses the `auth_attempts` table (queried via supabaseAdmin to bypass RLS).
 */
import { supabaseAdmin } from './supabase';

/** Number of consecutive failures that triggers a lockout */
const MAX_CONSECUTIVE_FAILURES = 5;

/** Lockout window in minutes */
const LOCKOUT_WINDOW_MINUTES = 15;

/** Message returned to users when their account is locked */
export const LOCKOUT_MESSAGE =
  'Account temporarily locked due to too many failed attempts. Please try again in 15 minutes.';

/**
 * Checks whether an account is currently locked due to excessive failed attempts.
 *
 * The logic:
 * 1. Look at all auth attempts for the given email in the last 15 minutes.
 * 2. Find the most recent successful attempt (if any) in that window.
 * 3. Count consecutive failures since that success (or since the start of the window).
 * 4. If 5+ consecutive failures, the account is locked.
 */
export async function isAccountLocked(email: string): Promise<boolean> {
  const windowStart = new Date(Date.now() - LOCKOUT_WINDOW_MINUTES * 60 * 1000).toISOString();

  // Fetch attempts within the 15-minute window, ordered from newest to oldest
  const { data: attempts, error } = await supabaseAdmin
    .from('auth_attempts')
    .select('success, attempted_at')
    .eq('email', email)
    .gte('attempted_at', windowStart)
    .order('attempted_at', { ascending: false });

  if (error || !attempts) {
    // On query failure, do not lock (fail open to avoid blocking users)
    return false;
  }

  // Count consecutive failures from the most recent attempt backwards
  let consecutiveFailures = 0;
  for (const attempt of attempts) {
    if (attempt.success) {
      // A successful attempt resets the counter
      break;
    }
    consecutiveFailures++;
  }

  return consecutiveFailures >= MAX_CONSECUTIVE_FAILURES;
}

/**
 * Records an authentication attempt in the `auth_attempts` table.
 *
 * On a successful login, this record effectively resets the lockout counter
 * because `isAccountLocked` stops counting failures at the most recent success.
 */
export async function recordAuthAttempt(
  email: string,
  success: boolean,
  ipAddress?: string,
): Promise<void> {
  await supabaseAdmin.from('auth_attempts').insert({
    email,
    success,
    ip_address: ipAddress ?? null,
    attempted_at: new Date().toISOString(),
  });
}
