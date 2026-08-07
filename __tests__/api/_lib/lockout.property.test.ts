/**
 * Property 2: Account lockout after consecutive failures
 *
 * For any sequence of authentication attempts for a given email, if 5 or more
 * consecutive failed attempts occur within a 15-minute window, the account SHALL
 * be locked. For any sequence with fewer than 5 consecutive failures (or failures
 * spread across more than 15 minutes), the account SHALL remain unlocked.
 *
 * **Validates: Requirements 1.7**
 */
import fc from 'fast-check';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock supabaseAdmin before importing lockout
vi.mock('../../../api/_lib/supabase', () => ({
  supabaseAdmin: {
    from: vi.fn(),
  },
}));

import { isAccountLocked } from '../../../api/_lib/lockout';
import { supabaseAdmin } from '../../../api/_lib/supabase';

// --- Constants matching the implementation ---
const MAX_CONSECUTIVE_FAILURES = 5;
const LOCKOUT_WINDOW_MINUTES = 15;
const LOCKOUT_WINDOW_MS = LOCKOUT_WINDOW_MINUTES * 60 * 1000;

// --- Types ---
interface Attempt {
  success: boolean;
  attempted_at: string;
}

// --- Helpers ---

/**
 * Mocks the supabase query chain to return the given attempts.
 * The implementation queries auth_attempts within the 15-min window,
 * ordered by attempted_at descending (newest first).
 */
function mockAttempts(attempts: Attempt[]) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data: attempts, error: null }),
  };
  (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);
}

/**
 * Determines the expected lockout state by simulating the same logic
 * as the implementation: count consecutive failures from the most recent
 * attempt backwards until a success is found.
 *
 * The attempts are already assumed to be within the 15-min window and
 * sorted newest-first (as the implementation queries).
 */
function expectedLocked(attempts: Attempt[]): boolean {
  let consecutiveFailures = 0;
  for (const attempt of attempts) {
    if (attempt.success) break;
    consecutiveFailures++;
  }
  return consecutiveFailures >= MAX_CONSECUTIVE_FAILURES;
}

// --- Generators ---

/**
 * Generates a timestamp within the 15-minute lockout window (recent).
 * Returns ISO string, offset 1ms to LOCKOUT_WINDOW_MS-1 ms before "now".
 */
const recentTimestampArb = (now: number) =>
  fc
    .integer({ min: 1, max: LOCKOUT_WINDOW_MS - 1 })
    .map((offset) => new Date(now - offset).toISOString());

/**
 * Generates an attempt (success or failure) with a timestamp within the window.
 */
const attemptWithinWindowArb = (now: number) =>
  fc.record({
    success: fc.boolean(),
    attempted_at: recentTimestampArb(now),
  });

/**
 * Generates a sequence of exactly N consecutive failures, all within the window,
 * sorted newest-first.
 */
const consecutiveFailuresArb = (now: number, min: number, max: number) =>
  fc
    .integer({ min, max })
    .chain((count) =>
      fc
        .array(recentTimestampArb(now), { minLength: count, maxLength: count })
        .map((timestamps) =>
          timestamps
            .map((ts) => ({ success: false, attempted_at: ts }))
            .sort((a, b) => b.attempted_at.localeCompare(a.attempted_at)),
        ),
    );

describe('Property 2: Account lockout after consecutive failures', () => {
  const now = Date.now();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('locks account when N >= 5 consecutive failures within 15-minute window', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate 5 to 15 consecutive failures, all within the window
        consecutiveFailuresArb(now, MAX_CONSECUTIVE_FAILURES, 15),
        async (failures) => {
          mockAttempts(failures);
          const result = await isAccountLocked('test@example.com');
          expect(result).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('does NOT lock account when fewer than 5 consecutive failures within window', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate 0 to 4 consecutive failures
        consecutiveFailuresArb(now, 0, MAX_CONSECUTIVE_FAILURES - 1),
        async (failures) => {
          mockAttempts(failures);
          const result = await isAccountLocked('test@example.com');
          expect(result).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('does NOT lock when a success appears within the most recent 5 attempts (counter resets)', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate 1-4 failures followed by a success, then arbitrary older attempts
        fc.integer({ min: 1, max: MAX_CONSECUTIVE_FAILURES - 1 }).chain((failCount) =>
          fc
            .tuple(
              // Recent failures (before the success resets counter)
              fc.array(recentTimestampArb(now), { minLength: failCount, maxLength: failCount }),
              // The success that resets the counter
              recentTimestampArb(now),
              // Older failures after the success (don't affect lockout)
              fc.array(recentTimestampArb(now), { minLength: 0, maxLength: 10 }),
            )
            .map(([failTimestamps, successTs, olderFailTimestamps]) => {
              const recentFailures: Attempt[] = failTimestamps.map((ts) => ({
                success: false,
                attempted_at: ts,
              }));
              const successAttempt: Attempt = { success: true, attempted_at: successTs };
              const olderFailures: Attempt[] = olderFailTimestamps.map((ts) => ({
                success: false,
                attempted_at: ts,
              }));

              // Combine and sort newest first
              const all = [...recentFailures, successAttempt, ...olderFailures].sort((a, b) =>
                b.attempted_at.localeCompare(a.attempted_at),
              );
              return all;
            }),
        ),
        async (attempts) => {
          // Only test cases where the success actually limits failures to < 5
          let consecutiveBeforeSuccess = 0;
          for (const a of attempts) {
            if (a.success) break;
            consecutiveBeforeSuccess++;
          }
          fc.pre(consecutiveBeforeSuccess < MAX_CONSECUTIVE_FAILURES);

          mockAttempts(attempts);
          const result = await isAccountLocked('test@example.com');
          expect(result).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('failures older than 15 minutes do not count (not returned by query)', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate 0 to 4 recent failures — simulating that old ones were
        // filtered out by the DB query's gte() clause
        fc
          .integer({ min: 0, max: MAX_CONSECUTIVE_FAILURES - 1 })
          .chain((recentCount) =>
            fc
              .array(recentTimestampArb(now), { minLength: recentCount, maxLength: recentCount })
              .map((timestamps) =>
                timestamps
                  .map((ts) => ({ success: false, attempted_at: ts }))
                  .sort((a, b) => b.attempted_at.localeCompare(a.attempted_at)),
              ),
          ),
        async (queryResults) => {
          // The query already filters out old attempts via gte()
          // So even if there were many old failures, the mock returns
          // only the recent ones (< 5), so the account should NOT be locked.
          mockAttempts(queryResults);
          const result = await isAccountLocked('test@example.com');
          expect(result).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('arbitrary attempt sequences: lockout state matches expected oracle', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate arbitrary sequences of attempts within the window
        fc.array(attemptWithinWindowArb(now), { minLength: 0, maxLength: 20 }).map((attempts) =>
          // Sort newest first (as DB query returns)
          [...attempts].sort((a, b) => b.attempted_at.localeCompare(a.attempted_at)),
        ),
        async (attempts) => {
          const expected = expectedLocked(attempts);
          mockAttempts(attempts);
          const result = await isAccountLocked('test@example.com');
          expect(result).toBe(expected);
        },
      ),
      { numRuns: 500 },
    );
  });
});
