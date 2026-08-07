import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import {
  createRateLimiter,
  rateLimitMiddleware,
  clearRateLimitStore,
} from '../../../api/_middleware/rate-limit';

function createMockRequest(options: { url?: string; userId?: string; ip?: string }): VercelRequest {
  const req: Record<string, unknown> = {
    url: options.url ?? '/api/ai/team-builder',
    headers: {},
    socket: { remoteAddress: options.ip ?? '127.0.0.1' },
  };
  if (options.userId) {
    (req as any).user = { id: options.userId };
  }
  if (options.ip) {
    (req.headers as Record<string, string>)['x-forwarded-for'] = options.ip;
  }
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

describe('Rate Limiting Middleware', () => {
  beforeEach(() => {
    clearRateLimitStore();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows requests within the configured limit', async () => {
    const limiter = createRateLimiter({ maxRequests: 3, windowMs: 60_000 });
    const req = createMockRequest({ userId: 'user-1' });
    const res = createMockResponse();
    const next = vi.fn().mockResolvedValue(undefined);

    await limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res._status).toBeNull();

    await limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(2);

    await limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(3);
  });

  it('returns 429 when limit is exceeded', async () => {
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60_000 });
    const req = createMockRequest({ userId: 'user-2' });
    const next = vi.fn().mockResolvedValue(undefined);

    // First two requests should pass
    await limiter(req, createMockResponse(), next);
    await limiter(req, createMockResponse(), next);
    expect(next).toHaveBeenCalledTimes(2);

    // Third request should be rate limited
    const res = createMockResponse();
    await limiter(req, res, next);

    expect(next).toHaveBeenCalledTimes(2); // not called again
    expect(res._status).toBe(429);
    expect(res._body).toMatchObject({
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please try again later.',
    });
  });

  it('includes Retry-After header in 429 response', async () => {
    const limiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    const req = createMockRequest({ userId: 'user-3' });
    const next = vi.fn().mockResolvedValue(undefined);

    await limiter(req, createMockResponse(), next);

    // Advance 10 seconds into the window
    vi.advanceTimersByTime(10_000);

    const res = createMockResponse();
    await limiter(req, res, next);

    expect(res._status).toBe(429);
    expect(res._headers['Retry-After']).toBe('50'); // 60 - 10 = 50 seconds remaining
    expect((res._body as any).retryAfter).toBe(50);
  });

  it('resets the window after windowMs elapses', async () => {
    const limiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    const req = createMockRequest({ userId: 'user-4' });
    const next = vi.fn().mockResolvedValue(undefined);

    await limiter(req, createMockResponse(), next);
    expect(next).toHaveBeenCalledTimes(1);

    // Advance past the window
    vi.advanceTimersByTime(60_001);

    const res = createMockResponse();
    await limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(2);
    expect(res._status).toBeNull();
  });

  it('keys by user ID + endpoint — different users have separate limits', async () => {
    const limiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    const next = vi.fn().mockResolvedValue(undefined);

    const reqUser1 = createMockRequest({ userId: 'user-a', url: '/api/ai/team-builder' });
    const reqUser2 = createMockRequest({ userId: 'user-b', url: '/api/ai/team-builder' });

    await limiter(reqUser1, createMockResponse(), next);
    await limiter(reqUser2, createMockResponse(), next);

    expect(next).toHaveBeenCalledTimes(2); // both allowed
  });

  it('keys by user ID + endpoint — same user on different endpoints has separate limits', async () => {
    const limiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    const next = vi.fn().mockResolvedValue(undefined);

    const req1 = createMockRequest({ userId: 'user-x', url: '/api/ai/team-builder' });
    const req2 = createMockRequest({ userId: 'user-x', url: '/api/ai/battle-assistant' });

    await limiter(req1, createMockResponse(), next);
    await limiter(req2, createMockResponse(), next);

    expect(next).toHaveBeenCalledTimes(2); // both allowed
  });

  it('falls back to IP address when no user is authenticated', async () => {
    const limiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 });
    const next = vi.fn().mockResolvedValue(undefined);

    const req = createMockRequest({ ip: '192.168.1.1', url: '/api/auth/sign-in' });

    await limiter(req, createMockResponse(), next);

    const res = createMockResponse();
    await limiter(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res._status).toBe(429);
  });

  it('uses feature flag default when no options provided', async () => {
    // The default rateLimitMiddleware uses features.aiRequestsPerMinute (20 for personal)
    const req = createMockRequest({ userId: 'default-user' });
    const next = vi.fn().mockResolvedValue(undefined);

    // Should allow at least a few requests (feature flag default is 20)
    for (let i = 0; i < 20; i++) {
      await rateLimitMiddleware(req, createMockResponse(), next);
    }
    expect(next).toHaveBeenCalledTimes(20);

    // 21st should be blocked
    const res = createMockResponse();
    await rateLimitMiddleware(req, res, next);
    expect(res._status).toBe(429);
    expect(next).toHaveBeenCalledTimes(20);
  });
});
