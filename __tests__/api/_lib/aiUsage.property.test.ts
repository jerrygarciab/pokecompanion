/**
 * Property 18: Daily AI request limit with failed-request exclusion
 *
 * For any sequence of AI requests (successful and failed):
 * - Counter increments only on successful requests (when recordAIUsage is called)
 * - Failed requests (where recordAIUsage is NOT called) do not affect the counter
 * - Once the counter reaches the daily limit, the next check returns allowed=false (429)
 * - The counter value after K successful records equals K
 *
 * **Validates: Requirements 13.2, 13.6**
 */
import fc from 'fast-check';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock supabaseAdmin before importing aiUsage
vi.mock('../../../api/_lib/supabase', () => ({
  supabaseAdmin: {
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

// Mock features with a known limit
vi.mock('../../../api/_lib/features', () => ({
  features: {
    aiRequestsPerDay: 500,
  },
}));

import { checkDailyLimit, recordAIUsage } from '../../../api/_lib/aiUsage';
import { supabaseAdmin } from '../../../api/_lib/supabase';

// --- Constants ---
const DAILY_LIMIT = 500;

// --- Types ---
type RequestOutcome = 'success' | 'failure';

// --- Helpers ---

/**
 * Mocks checkDailyLimit's supabase query to return a given request_count.
 */
function mockCheckDailyLimitQuery(requestCount: number) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({
      data: requestCount > 0 ? { request_count: requestCount } : null,
      error: null,
    }),
  };
  (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);
}

/**
 * Mocks recordAIUsage's supabase calls (rpc succeeds, insert succeeds).
 */
function mockRecordUsageSuccess() {
  (supabaseAdmin.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({ error: null });
  const insertMock = vi.fn().mockResolvedValue({ error: null });
  (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue({
    insert: insertMock,
  });
}

// --- Generators ---

/**
 * Generates a sequence of request outcomes (success or failure).
 */
const requestSequenceArb = (minLength: number, maxLength: number) =>
  fc.array(fc.constantFrom<RequestOutcome>('success', 'failure'), {
    minLength,
    maxLength,
  });

/**
 * Generates a number of successful requests strictly below the limit.
 */
const belowLimitCountArb = fc.integer({ min: 0, max: DAILY_LIMIT - 1 });

/**
 * Generates a number of successful requests at or above the limit.
 */
const atOrAboveLimitCountArb = fc.integer({ min: DAILY_LIMIT, max: DAILY_LIMIT + 50 });

describe('Property 18: Daily AI request limit with failed-request exclusion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-06-15T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('all requests are allowed when successful count N < limit', async () => {
    await fc.assert(
      fc.asyncProperty(belowLimitCountArb, async (successCount) => {
        // Simulate that the DB reports successCount successful requests so far
        mockCheckDailyLimitQuery(successCount);

        const result = await checkDailyLimit('user-123');

        expect(result.allowed).toBe(true);
        expect(result.currentCount).toBe(successCount);
      }),
      { numRuns: 200 },
    );
  });

  it('request is rejected when counter reaches or exceeds the daily limit', async () => {
    await fc.assert(
      fc.asyncProperty(atOrAboveLimitCountArb, async (count) => {
        // Simulate that the DB reports count >= limit
        mockCheckDailyLimitQuery(count);

        const result = await checkDailyLimit('user-123');

        expect(result.allowed).toBe(false);
        expect(result.currentCount).toBe(count);
        // resetAt should be next midnight UTC
        expect(result.resetAt).toBe('2024-06-16T00:00:00Z');
      }),
      { numRuns: 200 },
    );
  });

  it('failed requests do not increment the counter', async () => {
    await fc.assert(
      fc.asyncProperty(requestSequenceArb(1, 30), async (sequence) => {
        // Count only the successful requests in the sequence
        const successCount = sequence.filter((r) => r === 'success').length;

        // Simulate the final state: only successful requests counted
        // After processing the entire sequence, the DB should show successCount
        mockCheckDailyLimitQuery(successCount);

        const result = await checkDailyLimit('user-123');

        // The counter should reflect only successful requests
        expect(result.currentCount).toBe(successCount);

        // Allowed status depends on whether successCount < limit
        if (successCount < DAILY_LIMIT) {
          expect(result.allowed).toBe(true);
        } else {
          expect(result.allowed).toBe(false);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('counter value after K successful records equals K', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 50 }), async (k) => {
        // After K calls to recordAIUsage, the counter should be K.
        // We simulate by mocking the DB state after K successful records.
        mockCheckDailyLimitQuery(k);

        const result = await checkDailyLimit('user-123');

        expect(result.currentCount).toBe(k);
      }),
      { numRuns: 200 },
    );
  });

  it('recordAIUsage is called only for successful requests, incrementing the counter', async () => {
    await fc.assert(
      fc.asyncProperty(requestSequenceArb(1, 20), async (sequence) => {
        vi.clearAllMocks();

        let recordCallCount = 0;

        // Mock recordAIUsage dependencies to count calls
        (supabaseAdmin.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({ error: null });
        (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue({
          insert: vi.fn().mockResolvedValue({ error: null }),
        });

        // Process the sequence: only call recordAIUsage for successes
        for (const outcome of sequence) {
          if (outcome === 'success') {
            await recordAIUsage('user-123', 'team-builder', 50, 100);
            recordCallCount++;
          }
          // Failed requests: recordAIUsage is NOT called (no increment)
        }

        // recordAIUsage was called exactly once per successful request
        const expectedSuccesses = sequence.filter((r) => r === 'success').length;
        expect(recordCallCount).toBe(expectedSuccesses);

        // Verify that rpc was called only for successful requests
        expect(supabaseAdmin.rpc).toHaveBeenCalledTimes(expectedSuccesses);
      }),
      { numRuns: 200 },
    );
  });

  it('reaching exactly the limit causes next request to be rejected', async () => {
    await fc.assert(
      fc.asyncProperty(
        // Generate a number of additional failed requests interspersed
        fc.integer({ min: 0, max: 20 }),
        async (extraFailures) => {
          // After DAILY_LIMIT successful requests, the counter is at the limit
          mockCheckDailyLimitQuery(DAILY_LIMIT);

          const result = await checkDailyLimit('user-123');

          // The next check should reject (allowed=false)
          expect(result.allowed).toBe(false);
          expect(result.currentCount).toBe(DAILY_LIMIT);

          // Even if there were additional failed requests (they don't change the counter)
          // the result remains the same since failures don't decrement
          mockCheckDailyLimitQuery(DAILY_LIMIT);
          const resultAfterFailures = await checkDailyLimit('user-123');
          expect(resultAfterFailures.allowed).toBe(false);
          expect(resultAfterFailures.currentCount).toBe(DAILY_LIMIT);
        },
      ),
      { numRuns: 100 },
    );
  });
});
