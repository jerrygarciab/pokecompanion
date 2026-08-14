import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const TEST_ORIGIN = 'http://localhost:8081';

// Mock lockout module
vi.mock('../../../api/_lib/lockout', () => ({
  isAccountLocked: vi.fn().mockResolvedValue(false),
  recordAuthAttempt: vi.fn().mockResolvedValue(undefined),
  LOCKOUT_MESSAGE:
    'Account temporarily locked due to too many failed attempts. Please try again in 15 minutes.',
}));

// Mock supabase
vi.mock('../../../api/_lib/supabase', () => ({
  supabaseAdmin: {
    auth: {
      signInWithPassword: vi.fn(),
    },
    from: vi.fn(() => ({
      insert: vi.fn().mockResolvedValue({ error: null }),
    })),
  },
}));

import { isAccountLocked, recordAuthAttempt } from '../../../api/_lib/lockout';
import { supabaseAdmin } from '../../../api/_lib/supabase';
import handler from '../../../api/auth/sign-in';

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
      origin: TEST_ORIGIN,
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

describe('POST /api/auth/sign-in', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isAccountLocked).mockResolvedValue(false);
    process.env.ALLOWED_ORIGIN = TEST_ORIGIN;
  });

  afterEach(() => {
    delete process.env.ALLOWED_ORIGIN;
  });

  it('returns 405 for non-POST methods', async () => {
    const req = createMockRequest({ method: 'GET' });
    const res = createMockResponse();
    await handler(req, res);
    expect(res._status).toBe(405);
    expect(res._body).toEqual({ error: 'Method not allowed' });
  });

  it('returns 400 for invalid email format', async () => {
    const req = createMockRequest({
      body: { email: 'notanemail', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);
    expect(res._status).toBe(400);
    expect((res._body as any).error).toBe('Validation failed');
  });

  it('returns 400 for password too short', async () => {
    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'Abc1' },
    });
    const res = createMockResponse();
    await handler(req, res);
    expect(res._status).toBe(400);
    expect((res._body as any).error).toBe('Validation failed');
  });

  it('returns 400 for password missing uppercase', async () => {
    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'lowercase1' },
    });
    const res = createMockResponse();
    await handler(req, res);
    expect(res._status).toBe(400);
    expect((res._body as any).error).toBe('Validation failed');
  });

  it('returns 400 for password missing digit', async () => {
    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'NoDigitHere' },
    });
    const res = createMockResponse();
    await handler(req, res);
    expect(res._status).toBe(400);
    expect((res._body as any).error).toBe('Validation failed');
  });

  it('returns 423 when account is locked', async () => {
    vi.mocked(isAccountLocked).mockResolvedValue(true);

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(res._status).toBe(423);
    expect((res._body as any).error).toContain('locked');
  });

  it('returns 401 with generic error on auth failure', async () => {
    vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials', status: 400 } as any,
    });

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(res._status).toBe(401);
    expect((res._body as any).error).toBe('The email or password is incorrect.');
  });

  it('does not reveal whether email or password is wrong (Req 1.4)', async () => {
    vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'User not found', status: 400 } as any,
    });

    const req = createMockRequest({
      body: { email: 'nonexistent@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(res._status).toBe(401);
    // Same generic message regardless of which field is wrong
    expect((res._body as any).error).toBe('The email or password is incorrect.');
  });

  it('returns 200 with user and session on success', async () => {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const mockSession = {
      access_token: 'test-token-abc',
      refresh_token: 'refresh-token-xyz',
      expires_at: expiresAt,
    };
    const mockUser = {
      id: 'user-uuid-123',
      email: 'user@example.com',
    };

    vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
      data: { user: mockUser as any, session: mockSession as any },
      error: null,
    });

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(res._status).toBe(200);
    expect((res._body as any).user.id).toBe('user-uuid-123');
    expect((res._body as any).user.email).toBe('user@example.com');
    expect((res._body as any).session.access_token).toBe('test-token-abc');
    expect((res._body as any).session.refresh_token).toBe('refresh-token-xyz');
    expect((res._body as any).session.expires_at).toBe(expiresAt);
  });

  it('sets secure session cookie on success (Req 1.6)', async () => {
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const mockSession = {
      access_token: 'session-token',
      refresh_token: 'refresh-token',
      expires_at: expiresAt,
    };
    const mockUser = {
      id: 'user-uuid',
      email: 'user@example.com',
    };

    vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
      data: { user: mockUser as any, session: mockSession as any },
      error: null,
    });

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(res._status).toBe(200);
    const cookies = res._headers['Set-Cookie'] as string[];
    expect(cookies).toBeDefined();

    const sessionCookie = cookies.find((c: string) => c.startsWith('session='));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain('session=session-token');
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('SameSite=Lax');
    expect(sessionCookie).toContain('Secure');
    expect(sessionCookie).toContain('Path=/');
    expect(sessionCookie).toContain('Expires=');
  });

  it('records failed auth attempt via lockout module', async () => {
    vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials', status: 400 } as any,
    });

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(recordAuthAttempt).toHaveBeenCalledWith('user@example.com', false, '127.0.0.1');
  });

  it('records successful auth attempt via lockout module', async () => {
    const mockSession = {
      access_token: 'token',
      refresh_token: 'refresh',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    };
    const mockUser = {
      id: 'user-uuid',
      email: 'user@example.com',
    };

    vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
      data: { user: mockUser as any, session: mockSession as any },
      error: null,
    });

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(recordAuthAttempt).toHaveBeenCalledWith('user@example.com', true, '127.0.0.1');
  });

  it('extracts IP from x-forwarded-for header', async () => {
    vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid', status: 400 } as any,
    });

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
      headers: { 'x-forwarded-for': '10.0.0.1, 192.168.1.1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(recordAuthAttempt).toHaveBeenCalledWith('user@example.com', false, '10.0.0.1');
  });

  it('checks lockout before attempting authentication', async () => {
    vi.mocked(isAccountLocked).mockResolvedValue(true);

    const req = createMockRequest({
      body: { email: 'user@example.com', password: 'ValidPass1' },
    });
    const res = createMockResponse();
    await handler(req, res);

    expect(res._status).toBe(423);
    // signInWithPassword should NOT be called when locked
    expect(supabaseAdmin.auth.signInWithPassword).not.toHaveBeenCalled();
  });
});
