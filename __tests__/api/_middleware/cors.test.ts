import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { corsMiddleware } from '../../../api/_middleware/cors';

function createMockRequest(options: { method?: string; origin?: string }): VercelRequest {
  return {
    method: options.method ?? 'GET',
    headers: {
      origin: options.origin,
    },
  } as unknown as VercelRequest;
}

function createMockResponse(): VercelResponse & {
  _status: number | null;
  _headers: Record<string, string>;
  _body: unknown;
  _ended: boolean;
} {
  const res = {
    _status: null as number | null,
    _headers: {} as Record<string, string>,
    _body: undefined as unknown,
    _ended: false,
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
      res._ended = true;
      return res;
    },
    end() {
      res._ended = true;
      return res;
    },
  };
  return res as unknown as VercelResponse & typeof res;
}

describe('CORS Middleware', () => {
  const ALLOWED = 'https://pokecompanion.example.com';
  const originalEnv = process.env.ALLOWED_ORIGIN;

  beforeEach(() => {
    process.env.ALLOWED_ORIGIN = ALLOWED;
  });

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.ALLOWED_ORIGIN;
    } else {
      process.env.ALLOWED_ORIGIN = originalEnv;
    }
  });

  it('rejects requests with no Origin header with 403', async () => {
    const req = createMockRequest({ origin: undefined });
    const res = createMockResponse();
    const next = vi.fn();

    await corsMiddleware(req, res, next);

    expect(res._status).toBe(403);
    expect(res._body).toEqual({ error: 'Origin not allowed' });
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects requests with disallowed origin with 403', async () => {
    const req = createMockRequest({ origin: 'https://evil.com' });
    const res = createMockResponse();
    const next = vi.fn();

    await corsMiddleware(req, res, next);

    expect(res._status).toBe(403);
    expect(res._body).toEqual({ error: 'Origin not allowed' });
    expect(next).not.toHaveBeenCalled();
  });

  it('handles preflight OPTIONS with 204 and CORS headers', async () => {
    const req = createMockRequest({ method: 'OPTIONS', origin: ALLOWED });
    const res = createMockResponse();
    const next = vi.fn();

    await corsMiddleware(req, res, next);

    expect(res._status).toBe(204);
    expect(res._headers['Access-Control-Allow-Origin']).toBe(ALLOWED);
    expect(res._headers['Access-Control-Allow-Methods']).toContain('GET');
    expect(res._headers['Access-Control-Allow-Methods']).toContain('POST');
    expect(res._headers['Access-Control-Allow-Headers']).toContain('Content-Type');
    expect(res._headers['Access-Control-Allow-Headers']).toContain('Authorization');
    expect(res._headers['Access-Control-Max-Age']).toBe('86400');
    expect(res._ended).toBe(true);
    expect(next).not.toHaveBeenCalled();
  });

  it('sets CORS headers and calls next for allowed origin GET request', async () => {
    const req = createMockRequest({ method: 'GET', origin: ALLOWED });
    const res = createMockResponse();
    const next = vi.fn().mockResolvedValue(undefined);

    await corsMiddleware(req, res, next);

    expect(res._headers['Access-Control-Allow-Origin']).toBe(ALLOWED);
    expect(res._headers['Access-Control-Allow-Methods']).toContain('GET');
    expect(res._headers['Access-Control-Allow-Headers']).toContain('Authorization');
    expect(next).toHaveBeenCalledTimes(1);
    expect(res._status).toBeNull(); // status set by the route handler, not middleware
  });

  it('sets CORS headers and calls next for allowed origin POST request', async () => {
    const req = createMockRequest({ method: 'POST', origin: ALLOWED });
    const res = createMockResponse();
    const next = vi.fn().mockResolvedValue(undefined);

    await corsMiddleware(req, res, next);

    expect(res._headers['Access-Control-Allow-Origin']).toBe(ALLOWED);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('rejects origin that is a substring of allowed origin', async () => {
    const req = createMockRequest({ origin: 'https://pokecompanion.example' });
    const res = createMockResponse();
    const next = vi.fn();

    await corsMiddleware(req, res, next);

    expect(res._status).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects origin that has allowed origin as prefix', async () => {
    const req = createMockRequest({ origin: ALLOWED + '.evil.com' });
    const res = createMockResponse();
    const next = vi.fn();

    await corsMiddleware(req, res, next);

    expect(res._status).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});
