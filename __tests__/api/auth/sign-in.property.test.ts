/**
 * Property 1: Auth error messages are generic
 *
 * For any combination of email and password where authentication fails
 * (whether due to invalid email, wrong password, non-existent account, or
 * other auth errors), the error response SHALL always contain the same generic
 * message "The email or password is incorrect." without revealing which field
 * caused the failure. The error status is always 401. No response field should
 * indicate whether the email exists.
 *
 * **Validates: Requirements 1.4**
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import fc from 'fast-check';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock lockout module — always unlocked for these tests
vi.mock('../../../api/_lib/lockout', () => ({
  isAccountLocked: vi.fn().mockResolvedValue(false),
  recordAuthAttempt: vi.fn().mockResolvedValue(undefined),
  LOCKOUT_MESSAGE:
    'Account temporarily locked due to too many failed attempts. Please try again in 15 minutes.',
}));

// Mock supabase — signInWithPassword will be configured per test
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

import { supabaseAdmin } from '../../../api/_lib/supabase';
import handler from '../../../api/auth/sign-in';

// --- Helpers ---

const TEST_ORIGIN = 'http://localhost:8081';

function createMockRequest(body: unknown): VercelRequest {
  return {
    method: 'POST',
    body,
    headers: {
      'content-length': body ? String(JSON.stringify(body).length) : '0',
      origin: TEST_ORIGIN,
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

/**
 * Generator for valid-format credentials (passes Zod validation)
 * so that the request reaches Supabase auth and exercises the generic error path.
 */
const validCredentialsArb = fc.record({
  email: fc
    .tuple(fc.stringMatching(/^[a-z][a-z0-9]{0,9}$/), fc.stringMatching(/^[a-z][a-z0-9]{0,9}$/))
    .map(([local, domain]) => `${local}@${domain}.com`),
  password: fc
    .tuple(
      fc.stringMatching(/^[A-Z]$/),
      fc.stringMatching(/^[a-z]$/),
      fc.stringMatching(/^[0-9]$/),
      fc.stringMatching(/^[A-Za-z0-9]{5,20}$/),
    )
    .map(([upper, lower, digit, rest]) => `${upper}${lower}${digit}${rest}`),
});

/**
 * Different Supabase auth error scenarios — simulates all the ways
 * signInWithPassword can fail.
 */
const authErrorScenarios = [
  { message: 'Invalid login credentials', status: 400 },
  { message: 'User not found', status: 400 },
  { message: 'Email not confirmed', status: 400 },
  { message: 'Invalid password', status: 400 },
  { message: 'Account disabled', status: 403 },
  { message: 'Too many requests', status: 429 },
  { message: 'Unexpected server error', status: 500 },
];

const authErrorArb = fc.constantFrom(...authErrorScenarios);

// --- Property Tests ---

describe('Property 1: Auth error messages are generic', () => {
  beforeEach(() => {
    process.env.ALLOWED_ORIGIN = TEST_ORIGIN;
    vi.clearAllMocks();
  });

  it('all auth failure types produce the same generic 401 response', async () => {
    await fc.assert(
      fc.asyncProperty(validCredentialsArb, authErrorArb, async (credentials, errorScenario) => {
        // Configure mock to return the specific error scenario
        vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
          data: { user: null, session: null },
          error: {
            message: errorScenario.message,
            status: errorScenario.status,
          } as any,
        });

        const req = createMockRequest(credentials);
        const res = createMockResponse();
        await handler(req, res);

        // Status is always 401
        expect(res._status).toBe(401);

        // Error message is always the same generic message
        const body = res._body as Record<string, unknown>;
        expect(body.error).toBe('The email or password is incorrect.');

        // Response should not contain any field that reveals which credential
        // was incorrect (no "email", "password", "field", "reason" keys)
        const bodyStr = JSON.stringify(body).toLowerCase();
        expect(bodyStr).not.toContain('"email"');
        expect(bodyStr).not.toContain('"password"');
        expect(bodyStr).not.toContain('"field"');
        expect(bodyStr).not.toContain('"reason"');
        expect(bodyStr).not.toContain('not found');
        expect(bodyStr).not.toContain('not confirmed');
        expect(bodyStr).not.toContain('disabled');
      }),
      { numRuns: 50 },
    );
  });

  it('response body structure is identical regardless of failure cause', async () => {
    await fc.assert(
      fc.asyncProperty(
        validCredentialsArb,
        authErrorArb,
        authErrorArb,
        async (credentials, error1, error2) => {
          // First call with error1
          vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
            data: { user: null, session: null },
            error: { message: error1.message, status: error1.status } as any,
          });

          const req1 = createMockRequest(credentials);
          const res1 = createMockResponse();
          await handler(req1, res1);

          // Second call with error2
          vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
            data: { user: null, session: null },
            error: { message: error2.message, status: error2.status } as any,
          });

          const req2 = createMockRequest(credentials);
          const res2 = createMockResponse();
          await handler(req2, res2);

          // Both responses must be structurally identical
          expect(res1._status).toBe(res2._status);
          expect(res1._body).toEqual(res2._body);
        },
      ),
      { numRuns: 30 },
    );
  });

  it('no session data is returned on authentication failure', async () => {
    await fc.assert(
      fc.asyncProperty(validCredentialsArb, authErrorArb, async (credentials, errorScenario) => {
        vi.mocked(supabaseAdmin.auth.signInWithPassword).mockResolvedValue({
          data: { user: null, session: null },
          error: { message: errorScenario.message, status: errorScenario.status } as any,
        });

        const req = createMockRequest(credentials);
        const res = createMockResponse();
        await handler(req, res);

        const body = res._body as Record<string, unknown>;

        // No session or user info should leak on failure
        expect(body).not.toHaveProperty('session');
        expect(body).not.toHaveProperty('user');
        expect(body).not.toHaveProperty('access_token');
        expect(body).not.toHaveProperty('refresh_token');
      }),
      { numRuns: 30 },
    );
  });
});
