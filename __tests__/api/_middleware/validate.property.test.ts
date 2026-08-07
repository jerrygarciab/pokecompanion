/**
 * Property 13: Request validation rejects invalid payloads
 *
 * For any request body that fails Zod schema validation or exceeds 1MB,
 * the API SHALL reject with status 400 (or 413) and a response body
 * identifying which specific fields failed validation. For any valid
 * request body ≤ 1MB, the middleware SHALL call next and attach validatedBody.
 *
 * **Validates: Requirements 9.1, 9.2**
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import fc from 'fast-check';
import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';

import type { ValidatedRequest } from '../../../api/_middleware/validate';
import { validateMiddleware } from '../../../api/_middleware/validate';

// --- Test Schema ---
const testSchema = z.object({
  name: z.string().min(1),
  age: z.number().int().min(0),
});

// --- Mock helpers ---

function createMockRequest(options: { body?: unknown; contentLength?: string }): VercelRequest {
  return {
    headers: {
      ...(options.contentLength !== undefined ? { 'content-length': options.contentLength } : {}),
    },
    body: options.body,
  } as unknown as VercelRequest;
}

function createMockResponse(): VercelResponse & {
  _status: number | null;
  _body: unknown;
} {
  const res = {
    _status: null as number | null,
    _body: undefined as unknown,
    status(code: number) {
      res._status = code;
      return res;
    },
    json(body: unknown) {
      res._body = body;
      return res;
    },
  };
  return res as unknown as VercelResponse & typeof res;
}

// --- Generators ---

/** Generates a valid payload that passes the test schema. */
const validPayloadArb = fc.record({
  name: fc.stringOf(
    fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '.split('')),
    { minLength: 1, maxLength: 50 },
  ),
  age: fc.integer({ min: 0, max: 1000 }),
});

/** Generates an invalid payload that fails the test schema in various ways. */
const invalidPayloadArb = fc.oneof(
  // Missing name field
  fc.record({ age: fc.integer({ min: 0, max: 100 }) }),
  // Missing age field
  fc.record({ name: fc.string({ minLength: 1, maxLength: 20 }) }),
  // Empty name (violates min(1))
  fc.record({
    name: fc.constant(''),
    age: fc.integer({ min: 0, max: 100 }),
  }),
  // Negative age (violates min(0))
  fc.record({
    name: fc.string({ minLength: 1, maxLength: 20 }),
    age: fc.integer({ min: -1000, max: -1 }),
  }),
  // Name is wrong type (number instead of string)
  fc.record({
    name: fc.integer() as fc.Arbitrary<any>,
    age: fc.integer({ min: 0, max: 100 }),
  }),
  // Age is wrong type (string instead of number)
  fc.record({
    name: fc.string({ minLength: 1, maxLength: 20 }),
    age: fc.string({ minLength: 1, maxLength: 10 }) as fc.Arbitrary<any>,
  }),
  // Empty object
  fc.constant({}),
  // Null body
  fc.constant(null),
  // Non-integer age (float)
  fc.record({
    name: fc.string({ minLength: 1, maxLength: 20 }),
    age: fc
      .double({ min: 0.1, max: 100, noNaN: true, noDefaultInfinity: true })
      .filter((n) => !Number.isInteger(n)),
  }),
);

/** Generates a content-length value that exceeds 1MB (> 1048576). */
const oversizedContentLengthArb = fc.integer({ min: 1_048_577, max: 10_000_000 }).map(String);

/** Generates a content-length value at or below 1MB (≤ 1048576). */
const validContentLengthArb = fc.integer({ min: 1, max: 1_048_576 }).map(String);

// --- Property Tests ---

describe('Property 13: Request validation rejects invalid payloads', () => {
  const middleware = validateMiddleware(testSchema);

  it('invalid payloads always return 400 with field errors and do NOT call next', async () => {
    await fc.assert(
      fc.asyncProperty(invalidPayloadArb, validContentLengthArb, async (body, contentLength) => {
        const req = createMockRequest({ body, contentLength });
        const res = createMockResponse();
        const next = vi.fn().mockResolvedValue(undefined);

        await middleware(req, res, next);

        // Must reject with 400
        expect(res._status).toBe(400);
        // Must have VALIDATION_ERROR code
        expect(res._body).toMatchObject({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Request body failed validation',
        });
        // Must contain field error details
        const responseBody = res._body as { details: Record<string, string[]> };
        expect(responseBody.details).toBeDefined();
        expect(Object.keys(responseBody.details).length).toBeGreaterThan(0);
        // Must NOT call next
        expect(next).not.toHaveBeenCalled();
      }),
      { numRuns: 200 },
    );
  });

  it('valid payloads with size ≤ 1MB call next and attach validatedBody', async () => {
    await fc.assert(
      fc.asyncProperty(validPayloadArb, validContentLengthArb, async (body, contentLength) => {
        const req = createMockRequest({ body, contentLength });
        const res = createMockResponse();
        const next = vi.fn().mockResolvedValue(undefined);

        await middleware(req, res, next);

        // Must call next
        expect(next).toHaveBeenCalledTimes(1);
        // Must attach validatedBody with parsed data
        const validatedReq = req as ValidatedRequest;
        expect(validatedReq.validatedBody).toEqual(body);
        // Must NOT set error status
        expect(res._status).toBeNull();
      }),
      { numRuns: 200 },
    );
  });

  it('payloads exceeding 1MB return 413 and do NOT call next', async () => {
    await fc.assert(
      fc.asyncProperty(validPayloadArb, oversizedContentLengthArb, async (body, contentLength) => {
        const req = createMockRequest({ body, contentLength });
        const res = createMockResponse();
        const next = vi.fn().mockResolvedValue(undefined);

        await middleware(req, res, next);

        // Must reject with 413
        expect(res._status).toBe(413);
        expect(res._body).toMatchObject({
          status: 413,
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request body exceeds maximum size of 1MB',
        });
        // Must NOT call next
        expect(next).not.toHaveBeenCalled();
      }),
      { numRuns: 100 },
    );
  });

  it('1MB boundary: content-length ≤ 1048576 passes size check, > 1048576 fails', async () => {
    await fc.assert(
      fc.asyncProperty(
        validPayloadArb,
        // Generate content-length values around the boundary
        fc.integer({ min: 1_048_570, max: 1_048_582 }),
        async (body, size) => {
          const req = createMockRequest({ body, contentLength: String(size) });
          const res = createMockResponse();
          const next = vi.fn().mockResolvedValue(undefined);

          await middleware(req, res, next);

          if (size <= 1_048_576) {
            // Should pass size check (valid body will also pass schema)
            expect(next).toHaveBeenCalledTimes(1);
            expect(res._status).toBeNull();
          } else {
            // Should be rejected with 413
            expect(res._status).toBe(413);
            expect(next).not.toHaveBeenCalled();
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('invalid payloads exceeding 1MB return 413 (size check happens before validation)', async () => {
    await fc.assert(
      fc.asyncProperty(
        invalidPayloadArb,
        oversizedContentLengthArb,
        async (body, contentLength) => {
          const req = createMockRequest({ body, contentLength });
          const res = createMockResponse();
          const next = vi.fn().mockResolvedValue(undefined);

          await middleware(req, res, next);

          // Size check takes priority: 413 not 400
          expect(res._status).toBe(413);
          expect(next).not.toHaveBeenCalled();
        },
      ),
      { numRuns: 100 },
    );
  });
});
