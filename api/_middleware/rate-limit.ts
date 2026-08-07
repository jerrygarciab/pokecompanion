import type { VercelRequest, VercelResponse } from '@vercel/node';

import { features } from '../_lib/features';

import type { AuthenticatedRequest } from './auth';

/**
 * Rate limiting middleware using a fixed-window in-memory store.
 * Keys requests by user ID (from auth) or IP as fallback, combined with the endpoint path.
 * Configurable via factory options or feature flags.
 * Returns 429 with Retry-After header when the limit is exceeded.
 */

interface RateLimitEntry {
  count: number;
  windowStart: number;
}

interface RateLimiterOptions {
  /** Maximum requests allowed per window. Defaults to features.aiRequestsPerMinute */
  maxRequests?: number;
  /** Window duration in milliseconds. Defaults to 60000 (1 minute) */
  windowMs?: number;
}

type Middleware = (
  req: VercelRequest,
  res: VercelResponse,
  next: () => Promise<void>,
) => Promise<void>;

/** In-memory store for rate limit tracking */
const store = new Map<string, RateLimitEntry>();

/**
 * Builds a rate-limit key from the user ID (or IP fallback) and the request path.
 */
function getKey(req: VercelRequest): string {
  const userId = (req as AuthenticatedRequest).user?.id ?? null;
  const identifier =
    userId ??
    req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ??
    req.socket?.remoteAddress ??
    'unknown';
  const endpoint = req.url?.split('?')[0] ?? '/';
  return `${identifier}:${endpoint}`;
}

/**
 * Factory function that creates a rate-limiting middleware.
 *
 * @param options - Configuration for max requests and window duration
 * @returns Middleware function that enforces the rate limit
 */
export function createRateLimiter(options: RateLimiterOptions = {}): Middleware {
  const maxRequests = options.maxRequests ?? features.aiRequestsPerMinute;
  const windowMs = options.windowMs ?? 60_000;

  return async (
    req: VercelRequest,
    res: VercelResponse,
    next: () => Promise<void>,
  ): Promise<void> => {
    const key = getKey(req);
    const now = Date.now();

    const entry = store.get(key);

    // If no entry or the window has expired, start a new window
    if (!entry || now - entry.windowStart >= windowMs) {
      store.set(key, { count: 1, windowStart: now });
      await next();
      return;
    }

    // Within current window — check if limit exceeded
    if (entry.count >= maxRequests) {
      const windowEnd = entry.windowStart + windowMs;
      const retryAfterSeconds = Math.ceil((windowEnd - now) / 1000);

      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
        retryAfter: retryAfterSeconds,
      });
      return;
    }

    // Within limit — increment and proceed
    entry.count += 1;
    await next();
  };
}

/**
 * Default rate limiter using feature flag configuration.
 * Convenience export for direct use without calling the factory.
 */
export const rateLimitMiddleware = createRateLimiter();

/**
 * Clears the in-memory rate limit store. Useful for testing.
 */
export function clearRateLimitStore(): void {
  store.clear();
}

/**
 * Exposed for testing — returns the internal store reference.
 */
export function getRateLimitStore(): Map<string, RateLimitEntry> {
  return store;
}
