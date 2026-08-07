import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';

import type { ValidatedRequest } from '../../../api/_middleware/validate';
import { validateMiddleware, withValidation } from '../../../api/_middleware/validate';

function createMockRequest(options: { body?: unknown; contentLength?: string }): VercelRequest {
  return {
    headers: {
      'content-length': options.contentLength,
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

const testSchema = z.object({
  name: z.string().min(1),
  age: z.number().int().min(0),
});

describe('validateMiddleware', () => {
  it('calls next and attaches validatedBody for valid input', async () => {
    const req = createMockRequest({
      body: { name: 'Pikachu', age: 5 },
      contentLength: '30',
    });
    const res = createMockResponse();
    const next = vi.fn().mockResolvedValue(undefined);

    const middleware = validateMiddleware(testSchema);
    await middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as ValidatedRequest).validatedBody).toEqual({ name: 'Pikachu', age: 5 });
    expect(res._status).toBeNull();
  });

  it('returns 413 when Content-Length exceeds 1MB', async () => {
    const req = createMockRequest({
      body: { name: 'Pikachu', age: 5 },
      contentLength: '1048577', // 1MB + 1 byte
    });
    const res = createMockResponse();
    const next = vi.fn();

    const middleware = validateMiddleware(testSchema);
    await middleware(req, res, next);

    expect(res._status).toBe(413);
    expect(res._body).toEqual({
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds maximum size of 1MB',
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('allows request at exactly 1MB boundary', async () => {
    const req = createMockRequest({
      body: { name: 'Pikachu', age: 5 },
      contentLength: '1048576', // exactly 1MB
    });
    const res = createMockResponse();
    const next = vi.fn().mockResolvedValue(undefined);

    const middleware = validateMiddleware(testSchema);
    await middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res._status).toBeNull();
  });

  it('returns 400 with field errors when body fails validation', async () => {
    const req = createMockRequest({
      body: { name: '', age: -1 },
      contentLength: '20',
    });
    const res = createMockResponse();
    const next = vi.fn();

    const middleware = validateMiddleware(testSchema);
    await middleware(req, res, next);

    expect(res._status).toBe(400);
    expect(res._body).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request body failed validation',
    });
    const details = (res._body as { details: Record<string, string[]> }).details;
    expect(details.name).toBeDefined();
    expect(details.age).toBeDefined();
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 400 with field errors when required fields are missing', async () => {
    const req = createMockRequest({
      body: {},
      contentLength: '2',
    });
    const res = createMockResponse();
    const next = vi.fn();

    const middleware = validateMiddleware(testSchema);
    await middleware(req, res, next);

    expect(res._status).toBe(400);
    const details = (res._body as { details: Record<string, string[]> }).details;
    expect(details.name).toBeDefined();
    expect(details.age).toBeDefined();
    expect(next).not.toHaveBeenCalled();
  });

  it('passes when Content-Length header is not present', async () => {
    const req = createMockRequest({
      body: { name: 'Charizard', age: 10 },
    });
    const res = createMockResponse();
    const next = vi.fn().mockResolvedValue(undefined);

    const middleware = validateMiddleware(testSchema);
    await middleware(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as ValidatedRequest).validatedBody).toEqual({ name: 'Charizard', age: 10 });
  });
});

describe('withValidation', () => {
  it('calls the handler with validated data for valid input', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const wrappedHandler = withValidation(testSchema)(handler);

    const req = createMockRequest({
      body: { name: 'Eevee', age: 3 },
      contentLength: '25',
    });
    const res = createMockResponse();

    await wrappedHandler(req, res);

    expect(handler).toHaveBeenCalledTimes(1);
    const calledReq = handler.mock.calls[0][0] as ValidatedRequest;
    expect(calledReq.validatedBody).toEqual({ name: 'Eevee', age: 3 });
  });

  it('returns 413 without calling handler for oversized body', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const wrappedHandler = withValidation(testSchema)(handler);

    const req = createMockRequest({
      body: { name: 'Eevee', age: 3 },
      contentLength: '2000000',
    });
    const res = createMockResponse();

    await wrappedHandler(req, res);

    expect(res._status).toBe(413);
    expect(handler).not.toHaveBeenCalled();
  });

  it('returns 400 without calling handler for invalid body', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const wrappedHandler = withValidation(testSchema)(handler);

    const req = createMockRequest({
      body: { name: 123, age: 'not a number' },
      contentLength: '30',
    });
    const res = createMockResponse();

    await wrappedHandler(req, res);

    expect(res._status).toBe(400);
    expect(res._body).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
    });
    expect(handler).not.toHaveBeenCalled();
  });
});
