/**
 * Property 5: API cache TTL behavior
 *
 * For any Pokémon identifier and point in time, if cached data exists and is younger
 * than 24 hours, the API SHALL return the cached data without calling the MCP server.
 * If cached data is older than 24 hours or absent, the API SHALL fetch from MCP.
 * If MCP returns an error and stale cache exists, the API SHALL serve the stale cached data.
 *
 * **Validates: Requirements 3.1, 3.2, 3.5**
 */
import fc from 'fast-check';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { getPokemon, clearCache } from '../../../api/_lib/pokeapi';

// --- Generators ---

/** Arbitrary valid Pokémon ID (1-1025) */
const pokemonIdArb = fc.integer({ min: 1, max: 1025 });

/** Time offset within 24h (1ms to just under 24h) in ms */
const withinTtlOffsetArb = fc.integer({ min: 1, max: 24 * 60 * 60 * 1000 - 1 });

/** Time offset beyond 24h (24h + 1ms to 72h) in ms */
const beyondTtlOffsetArb = fc.integer({ min: 24 * 60 * 60 * 1000 + 1, max: 72 * 60 * 60 * 1000 });

// --- Mock helpers ---

const mockFetch = vi.fn();

function makeFakeApiResponse(id: number) {
  return {
    ok: true,
    json: async () => ({
      id,
      name: `pokemon-${id}`,
      sprites: {
        front_default: `https://sprites/${id}.png`,
        other: { 'official-artwork': { front_default: `https://artwork/${id}.png` } },
      },
      types: [{ slot: 1, type: { name: 'normal' } }],
      stats: [{ base_stat: 50, stat: { name: 'hp' } }],
      moves: [
        {
          move: { name: 'tackle' },
          version_group_details: [{ move_learn_method: { name: 'level-up' }, level_learned_at: 1 }],
        },
      ],
      abilities: [{ ability: { name: 'run-away' }, is_hidden: false }],
      height: 10,
      weight: 100,
    }),
  };
}

function makeFetchError() {
  return {
    ok: false,
    status: 500,
    statusText: 'Internal Server Error',
  };
}

describe('Property 5: API cache TTL behavior', () => {
  let currentTime: number;

  beforeEach(() => {
    clearCache();
    currentTime = 1000000000000; // Fixed starting point
    vi.spyOn(Date, 'now').mockImplementation(() => currentTime);
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('cache hit within 24h returns data without calling API again', async () => {
    await fc.assert(
      fc.asyncProperty(pokemonIdArb, withinTtlOffsetArb, async (id, timeOffset) => {
        clearCache();
        mockFetch.mockReset();
        currentTime = 1000000000000;

        // Initial fetch populates cache
        mockFetch.mockResolvedValueOnce(makeFakeApiResponse(id));
        await getPokemon(id);
        expect(mockFetch).toHaveBeenCalledTimes(1);

        // Advance time within TTL
        currentTime += timeOffset;

        // Second call should use cache — no additional fetch
        const result = await getPokemon(id);
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(result.id).toBe(id);
        expect(result.name).toBe(`pokemon-${id}`);
      }),
      { numRuns: 100 },
    );
  });

  it('cache expired beyond 24h triggers a new API call', async () => {
    await fc.assert(
      fc.asyncProperty(pokemonIdArb, beyondTtlOffsetArb, async (id, timeOffset) => {
        clearCache();
        mockFetch.mockReset();
        currentTime = 1000000000000;

        // Initial fetch
        mockFetch.mockResolvedValueOnce(makeFakeApiResponse(id));
        await getPokemon(id);
        expect(mockFetch).toHaveBeenCalledTimes(1);

        // Advance time beyond TTL
        currentTime += timeOffset;

        // Second call should trigger a new fetch
        mockFetch.mockResolvedValueOnce(makeFakeApiResponse(id));
        await getPokemon(id);
        expect(mockFetch).toHaveBeenCalledTimes(2);
      }),
      { numRuns: 100 },
    );
  });

  it('on API error with stale cache: returns stale data without throwing', async () => {
    await fc.assert(
      fc.asyncProperty(pokemonIdArb, beyondTtlOffsetArb, async (id, timeOffset) => {
        clearCache();
        mockFetch.mockReset();
        currentTime = 1000000000000;
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        // Initial fetch populates cache
        mockFetch.mockResolvedValueOnce(makeFakeApiResponse(id));
        await getPokemon(id);

        // Expire the cache
        currentTime += timeOffset;

        // API fails
        mockFetch.mockResolvedValueOnce(makeFetchError());

        // Should return stale data, not throw
        const result = await getPokemon(id);
        expect(result.id).toBe(id);
        expect(result.name).toBe(`pokemon-${id}`);

        warnSpy.mockRestore();
      }),
      { numRuns: 100 },
    );
  });

  it('on API error with no cache: throws error', async () => {
    await fc.assert(
      fc.asyncProperty(pokemonIdArb, async (id) => {
        clearCache();
        mockFetch.mockReset();
        currentTime = 1000000000000;

        // API fails on first call (no cache exists)
        mockFetch.mockResolvedValueOnce(makeFetchError());

        await expect(getPokemon(id)).rejects.toThrow('PokeAPI request failed');
      }),
      { numRuns: 100 },
    );
  });

  it('fetch count after N requests to same ID within TTL window is exactly 1', async () => {
    await fc.assert(
      fc.asyncProperty(
        pokemonIdArb,
        fc.integer({ min: 2, max: 10 }), // N total requests
        fc.array(fc.integer({ min: 0, max: 1000000 }), { minLength: 1, maxLength: 9 }), // time increments
        async (id, requestCount, timeIncrements) => {
          clearCache();
          mockFetch.mockReset();
          currentTime = 1000000000000;

          // Initial fetch
          mockFetch.mockResolvedValueOnce(makeFakeApiResponse(id));
          await getPokemon(id);

          // Make additional requests within TTL window
          // Ensure total time stays within 24h by dividing available time evenly
          const maxTotalOffset = 24 * 60 * 60 * 1000 - 1;
          const additionalRequests = Math.min(requestCount - 1, timeIncrements.length);

          for (let i = 0; i < additionalRequests; i++) {
            // Each increment stays small enough that total doesn't exceed 24h
            const increment = Math.floor(maxTotalOffset / requestCount);
            currentTime += Math.min(timeIncrements[i], increment);
            await getPokemon(id);
          }

          // Should have only called fetch once
          expect(mockFetch).toHaveBeenCalledTimes(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});
