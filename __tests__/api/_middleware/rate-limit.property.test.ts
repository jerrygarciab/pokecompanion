/**
 * Property 15: Rate limiting enforces configured thresholds
 *
 * For any configured limit N (1-100) and any number of requests M:
 * - If M ≤ N, all requests succeed (next is called)
 * - If M > N, the first N succeed and request N+1 onwards get 429
 * - After the window expires, the counter resets and new requests succeed
 * - The Retry-After header in 429 responses is always a positive number ≤ windowMs/1000
 *
 * **Validates: Requirements 9.5, 9.9**
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import fc from 'fast-check';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { createRateLimiter, clearRateLimitStore } from '../../../api/_middleware/rate-limit';

// --- Test Helpers ---

function createMockRequest(userId: string, url: string = '/api/ai/team-builder'): VercelRequest {
  const req: Record<string, unknown> = {
    url,
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
    user: { id: userId },
  };
  return req as unknown as VercelRequest;
}

function createMockResponse(): VercelResponse & {
  _status: number | null;
  _headers: Record<string, string>;
  _body: unknown;
} {
  const res = {
    _status: null as number | null,
    _headers: {} as Record<string, string>,
    _body: undefined as unknown,
    status(code: number) {
      res._status = code;
      return res;
    },
    setHeader(key: string, value: string) {
      res._headers[key] = value;
      return res;
    },
    json(body: unknown) {
      res._body = body;
      return res;
    },
  };
  return res as unknown as VercelResponse & typeof res;
}

// --- Property Tests ---

describe('Property 15: Rate limiting enforces configured thresholds', () => {
  beforeEach(() => {
    clearRateLimitStore();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('requests within limit N all succeed, request N+1 gets 429', async () => {
    await fc.assert(
      fc.asyncProperty(
        // N: configured max requests (1-100)
        fc.integer({ min: 1, max: 100 }),
        // M: total requests to send (1 to N+10, capped reasonably)
        fc.integer({ min: 1, max: 110 }),
        // windowMs: window duration in ms (1s to 5min)
        fc.integer({ min: 1000, max: 300_000 }),
        // userId: unique per test run to avoid collisions
        fc.uuid(),
        async (maxRequests, totalRequests, windowMs, userId) => {
          // Cap totalRequests to a reasonable range relative to maxRequests
          const M = Math.min(totalRequests, maxRequests + 10);

          clearRateLimitStore();
          const limiter = createRateLimiter({ maxRequests, windowMs });
          const req = createMockRequest(userId);
          const next = vi.fn().mockResolvedValue(undefined);

          let successCount = 0;
          let rejectedCount = 0;

          for (let i = 0; i < M; i++) {
            const res = createMockResponse();
            await limiter(req, res, next);

            if (res._status === 429) {
              rejectedCount++;
            } else {
              successCount++;
            }
          }

          // First min(M, N) requests should succeed
          const expectedSuccesses = Math.min(M, maxRequests);
          expect(successCount).toBe(expectedSuccesses);

          // Remaining requests should be rejected
          const expectedRejections = Math.max(0, M - maxRequests);
          expect(rejectedCount).toBe(expectedRejections);

          // next() should have been called exactly expectedSuccesses times
          expect(next).toHaveBeenCalledTimes(expectedSuccesses);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('after window expires, counter resets and new requests succeed', async () => {
    await fc.assert(
      fc.asyncProperty(
        // N: configured max requests (1-50)
        fc.integer({ min: 1, max: 50 }),
        // windowMs: window duration (1s to 2min)
        fc.integer({ min: 1000, max: 120_000 }),
        // userId
        fc.uuid(),
        async (maxRequests, windowMs, userId) => {
          clearRateLimitStore();
          const limiter = createRateLimiter({ maxRequests, windowMs });
          const req = createMockRequest(userId);
          const next = vi.fn().mockResolvedValue(undefined);

          // Exhaust the limit
          for (let i = 0; i < maxRequests; i++) {
            const res = createMockResponse();
            await limiter(req, res, next);
          }
          expect(next).toHaveBeenCalledTimes(maxRequests);

          // Confirm next request is rejected
          const rejectedRes = createMockResponse();
          await limiter(req, rejectedRes, next);
          expect(rejectedRes._status).toBe(429);

          // Advance time past the window
          vi.advanceTimersByTime(windowMs + 1);

          // New request should succeed (counter reset)
          const afterResetRes = createMockResponse();
          await limiter(req, afterResetRes, next);
          expect(next).toHaveBeenCalledTimes(maxRequests + 1);
          expect(afterResetRes._status).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('Retry-After header is always positive and ≤ windowMs/1000', async () => {
    await fc.assert(
      fc.asyncProperty(
        // N: small limit to quickly trigger 429
        fc.integer({ min: 1, max: 20 }),
        // windowMs: window duration (1s to 5min)
        fc.integer({ min: 1000, max: 300_000 }),
        // timeElapsedMs: how long into the window before the excess request
        fc.integer({ min: 0, max: 299_000 }),
        // userId
        fc.uuid(),
        async (maxRequests, windowMs, timeElapsedMs, userId) => {
          // Ensure timeElapsed is within the window
          const elapsed = Math.min(timeElapsedMs, windowMs - 1);

          clearRateLimitStore();
          const limiter = createRateLimiter({ maxRequests, windowMs });
          const req = createMockRequest(userId);
          const next = vi.fn().mockResolvedValue(undefined);

          // Exhaust the limit
          for (let i = 0; i < maxRequests; i++) {
            const res = createMockResponse();
            await limiter(req, res, next);
          }

          // Advance time within the window
          vi.advanceTimersByTime(elapsed);

          // This request should be rejected with 429
          const res = createMockResponse();
          await limiter(req, res, next);
          expect(res._status).toBe(429);

          // Verify Retry-After header
          const retryAfter = Number(res._headers['Retry-After']);
          expect(retryAfter).toBeGreaterThan(0);
          expect(retryAfter).toBeLessThanOrEqual(Math.ceil(windowMs / 1000));

          // Also verify it matches the response body
          expect((res._body as any).retryAfter).toBe(retryAfter);
        },
      ),
      { numRuns: 100 },
    );
  });
});
