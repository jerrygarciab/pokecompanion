import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const TEST_ORIGIN = 'http://localhost:8081';

// Mock the pokeapi module
vi.mock('../../api/_lib/pokeapi', () => ({
  getAllAbilities: vi.fn(),
}));

import { getAllAbilities } from '../../api/_lib/pokeapi';
import handler from '../../api/pokemon/abilities';

function createMockRequest(options: {
  method?: string;
  query?: Record<string, string | undefined>;
}): VercelRequest {
  return {
    method: options.method ?? 'GET',
    query: options.query ?? {},
    headers: {
      origin: TEST_ORIGIN,
    },
  } as unknown as VercelRequest;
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
    end() {
      return res;
    },
  };
  return res as unknown as VercelResponse & typeof res;
}

describe('GET /api/pokemon/abilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ALLOWED_ORIGIN = TEST_ORIGIN;
  });

  afterEach(() => {
    delete process.env.ALLOWED_ORIGIN;
  });

  it('returns 200 with full abilities array when no query param', async () => {
    const mockAbilities = ['adaptability', 'aftermath', 'air-lock', 'intimidate', 'levitate'];
    vi.mocked(getAllAbilities).mockResolvedValue(mockAbilities);

    const req = createMockRequest({});
    const res = createMockResponse();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(res._body).toEqual({ abilities: mockAbilities });
  });

  it('returns 200 with filtered results when q param is provided', async () => {
    const mockAbilities = ['adaptability', 'aftermath', 'air-lock', 'intimidate', 'levitate'];
    vi.mocked(getAllAbilities).mockResolvedValue(mockAbilities);

    const req = createMockRequest({ query: { q: 'adapt' } });
    const res = createMockResponse();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(res._body).toEqual({ abilities: ['adaptability'] });
  });

  it('filters case-insensitively', async () => {
    const mockAbilities = ['adaptability', 'aftermath', 'air-lock', 'intimidate', 'levitate'];
    vi.mocked(getAllAbilities).mockResolvedValue(mockAbilities);

    const req = createMockRequest({ query: { q: 'AIR' } });
    const res = createMockResponse();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(res._body).toEqual({ abilities: ['air-lock'] });
  });

  it('returns empty array when no abilities match the query', async () => {
    const mockAbilities = ['adaptability', 'aftermath', 'air-lock'];
    vi.mocked(getAllAbilities).mockResolvedValue(mockAbilities);

    const req = createMockRequest({ query: { q: 'zzz' } });
    const res = createMockResponse();

    await handler(req, res);

    expect(res._status).toBe(200);
    expect(res._body).toEqual({ abilities: [] });
  });

  it('returns 503 when getAllAbilities throws an error', async () => {
    vi.mocked(getAllAbilities).mockRejectedValue(new Error('PokeAPI request failed: 500'));

    const req = createMockRequest({});
    const res = createMockResponse();

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await handler(req, res);

    expect(res._status).toBe(503);
    expect(res._body).toEqual({
      error: 'Ability data is temporarily unavailable. Please try again later.',
    });

    errorSpy.mockRestore();
  });

  it('returns 405 for non-GET methods', async () => {
    const req = createMockRequest({ method: 'POST' });
    const res = createMockResponse();

    await handler(req, res);

    expect(res._status).toBe(405);
    expect(res._body).toEqual({ error: 'Method not allowed' });
  });
});
