import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Module-level mocks ---

// Mock Supabase
const mockSignInWithPassword = vi.fn();
const mockGetUser = vi.fn();

vi.mock('../../api/_lib/supabase', () => ({
  supabaseAdmin: {
    auth: {
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      getUser: (...args: unknown[]) => mockGetUser(...args),
    },
    from: vi.fn(() => ({
      insert: vi.fn().mockResolvedValue({ error: null }),
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          gte: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
      }),
    })),
  },
  createUserClient: vi.fn(),
}));

// Mock lockout module - allow sign-in by default
vi.mock('../../api/_lib/lockout', () => ({
  isAccountLocked: vi.fn().mockResolvedValue(false),
  recordAuthAttempt: vi.fn().mockResolvedValue(undefined),
  LOCKOUT_MESSAGE:
    'Account temporarily locked due to too many failed attempts. Please try again in 15 minutes.',
}));

// Mock CORS middleware - pass through
vi.mock('../../api/_middleware/cors', () => ({
  corsMiddleware: vi.fn(
    async (_req: VercelRequest, _res: VercelResponse, next: () => Promise<void>) => {
      await next();
    },
  ),
}));

import { authMiddleware } from '../../api/_middleware/auth';
import signInHandler from '../../api/auth/sign-in';
import signOutHandler from '../../api/auth/sign-out';

// --- Helper factories ---

function createMockRequest(options: {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | undefined>;
}): VercelRequest {
  return {
    method: options.method ?? 'POST',
    body: options.body,
    headers: {
      'content-length': options.body ? String(JSON.stringify(options.body).length) : '0',
      ...options.headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as VercelRequest;
}

function createMockResponse(): VercelResponse & {
  _status: number | null;
  _headers: Record<string, string | string[]>;
  _body: unknown;
} {
  const res = {
    _status: null as number | null,
    _headers: {} as Record<string, string | string[]>,
    _body: undefined as unknown,
    status(code: number) {
      res._status = code;
      return res;
    },
    setHeader(key: string, value: string | string[]) {
      res._headers[key] = value;
      return res;
    },
    json(body: unknown) {
      res._body = body;
      return res;
    },
    end() {
      return res;
    },
  };
  return res as unknown as VercelResponse & typeof res;
}

// --- Integration Tests ---

describe('Auth flow integration', () => {
  const validCredentials = {
    email: 'trainer@example.com',
    password: 'Pikachu123',
  };

  const mockUser = {
    id: 'user-uuid-123',
    email: 'trainer@example.com',
    aud: 'authenticated',
    role: 'authenticated',
  };

  const validAccessToken = 'valid-access-token-xyz';
  const validRefreshToken = 'valid-refresh-token-abc';
  const expiresAt = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now

  const mockSession = {
    access_token: validAccessToken,
    refresh_token: validRefreshToken,
    expires_at: expiresAt,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Sign-in → token → protected route → sign-out lifecycle', () => {
    it('1. Valid sign-in returns session with access_token', async () => {
      // Arrange: Supabase auth returns a valid session
      mockSignInWithPassword.mockResolvedValue({
        data: { user: mockUser, session: mockSession },
        error: null,
      });

      const req = createMockRequest({ body: validCredentials });
      const res = createMockResponse();

      // Act
      await signInHandler(req, res);

      // Assert: 200 with session containing access_token
      expect(res._status).toBe(200);
      const body = res._body as {
        user: { id: string; email: string };
        session: { access_token: string; refresh_token: string; expires_at: number };
      };
      expect(body.session.access_token).toBe(validAccessToken);
      expect(body.session.refresh_token).toBe(validRefreshToken);
      expect(body.session.expires_at).toBe(expiresAt);
      expect(body.user.id).toBe(mockUser.id);
      expect(body.user.email).toBe(mockUser.email);
    });

    it('2. The access_token can be used to access a protected route (authMiddleware passes)', async () => {
      // Arrange: getUser verifies the token and returns the user
      mockGetUser.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });

      const req = createMockRequest({
        method: 'GET',
        headers: { authorization: `Bearer ${validAccessToken}` },
      });
      const res = createMockResponse();

      // Act: run authMiddleware with a mock next() that sets a response
      let nextCalled = false;
      await authMiddleware(req, res, async () => {
        nextCalled = true;
        // Simulate protected route handler
        res.status(200).json({ data: 'protected resource' });
      });

      // Assert: next() was called (authentication passed), response is 200
      expect(nextCalled).toBe(true);
      expect(res._status).toBe(200);
      expect(res._body).toEqual({ data: 'protected resource' });
      expect(mockGetUser).toHaveBeenCalledWith(validAccessToken);
    });

    it('3. Sign-out clears the session cookie', async () => {
      // Arrange: user is authenticated (getUser works)
      mockGetUser.mockResolvedValue({
        data: { user: mockUser },
        error: null,
      });

      const req = createMockRequest({
        method: 'POST',
        headers: { authorization: `Bearer ${validAccessToken}` },
      });
      const res = createMockResponse();

      // Act
      await signOutHandler(req, res);

      // Assert: session cookie is cleared (expired in the past)
      expect(res._status).toBe(200);
      expect((res._body as { message: string }).message).toBe('Successfully signed out');
      const cookieHeader = res._headers['Set-Cookie'] as string;
      expect(cookieHeader).toBeDefined();
      expect(cookieHeader).toContain('session=');
      expect(cookieHeader).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    });

    it('4. Expired token results in 401 from protected routes', async () => {
      // Arrange: getUser rejects the expired/invalid token
      mockGetUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'Token expired', status: 401 },
      });

      const req = createMockRequest({
        method: 'GET',
        headers: { authorization: 'Bearer expired-token-abc' },
      });
      const res = createMockResponse();

      // Act: attempt authMiddleware with expired token
      let nextCalled = false;
      await authMiddleware(req, res, async () => {
        nextCalled = true;
      });

      // Assert: next() was NOT called, 401 returned
      expect(nextCalled).toBe(false);
      expect(res._status).toBe(401);
      expect((res._body as { code: string }).code).toBe('UNAUTHORIZED');
    });
  });

  describe('Session expiry redirect', () => {
    it('returns 401 when no authorization header is provided', async () => {
      const req = createMockRequest({
        method: 'GET',
        headers: {}, // no authorization header
      });
      const res = createMockResponse();

      let nextCalled = false;
      await authMiddleware(req, res, async () => {
        nextCalled = true;
      });

      // Assert: middleware blocks the request with 401
      expect(nextCalled).toBe(false);
      expect(res._status).toBe(401);
      expect((res._body as { code: string }).code).toBe('UNAUTHORIZED');
      expect((res._body as { message: string }).message).toBe(
        'Missing or invalid authorization token',
      );
    });

    it('returns 401 when authorization header is malformed (not Bearer)', async () => {
      const req = createMockRequest({
        method: 'GET',
        headers: { authorization: 'Basic some-credentials' },
      });
      const res = createMockResponse();

      let nextCalled = false;
      await authMiddleware(req, res, async () => {
        nextCalled = true;
      });

      expect(nextCalled).toBe(false);
      expect(res._status).toBe(401);
      expect((res._body as { code: string }).code).toBe('UNAUTHORIZED');
    });

    it('returns 401 when token is revoked server-side', async () => {
      // Simulate a revoked token: getUser returns an error
      mockGetUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'User not found or token revoked', status: 403 },
      });

      const req = createMockRequest({
        method: 'GET',
        headers: { authorization: 'Bearer revoked-token-123' },
      });
      const res = createMockResponse();

      let nextCalled = false;
      await authMiddleware(req, res, async () => {
        nextCalled = true;
      });

      expect(nextCalled).toBe(false);
      expect(res._status).toBe(401);
      expect((res._body as { code: string }).code).toBe('UNAUTHORIZED');
    });
  });
});
