import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import {
  getPokemon,
  getPokemonList,
  searchPokemon,
  getTypeEffectiveness,
  getEvolutionChain,
  clearCache,
} from '../../../api/_lib/pokeapi';

/**
 * Unit tests for api/_lib/pokeapi.ts
 * Tests caching behavior: fresh hit, stale-on-error, error with no cache.
 * Requirements: 3.1, 3.2, 3.5, 3.6
 */

// Mock fetch globally
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

// Fake PokeAPI responses
function makePokemonResponse(id: number) {
  return {
    id,
    name: `pokemon-${id}`,
    sprites: {
      front_default: `https://raw.githubusercontent.com/sprites/${id}.png`,
      other: {
        'official-artwork': {
          front_default: `https://raw.githubusercontent.com/artwork/${id}.png`,
        },
      },
    },
    types: [{ slot: 1, type: { name: 'fire' } }],
    stats: [{ base_stat: 78, stat: { name: 'hp' } }],
    moves: [
      {
        move: { name: 'flamethrower' },
        version_group_details: [{ move_learn_method: { name: 'level-up' }, level_learned_at: 36 }],
      },
    ],
    abilities: [{ ability: { name: 'blaze' }, is_hidden: false }],
    height: 17,
    weight: 905,
  };
}

function makeListResponse(count: number, offset: number, limit: number) {
  const results = Array.from({ length: limit }, (_, i) => ({
    name: `pokemon-${offset + i + 1}`,
    url: `https://pokeapi.co/api/v2/pokemon/${offset + i + 1}/`,
  }));
  return { count, results };
}

function makeTypeResponse(name: string) {
  return {
    name,
    damage_relations: {
      double_damage_to: [{ name: 'grass' }],
      half_damage_to: [{ name: 'water' }],
      no_damage_to: [{ name: 'dragon' }],
    },
  };
}

function makeSpeciesResponse(pokemonId: number) {
  return {
    evolution_chain: { url: `https://pokeapi.co/api/v2/evolution-chain/${pokemonId}/` },
  };
}

function makeEvolutionChainResponse() {
  return {
    chain: {
      species: { name: 'charmander', url: 'https://pokeapi.co/api/v2/pokemon-species/4/' },
      evolution_details: [],
      evolves_to: [
        {
          species: { name: 'charmeleon', url: 'https://pokeapi.co/api/v2/pokemon-species/5/' },
          evolution_details: [{ trigger: { name: 'level-up' }, min_level: 16 }],
          evolves_to: [
            {
              species: { name: 'charizard', url: 'https://pokeapi.co/api/v2/pokemon-species/6/' },
              evolution_details: [{ trigger: { name: 'level-up' }, min_level: 36 }],
              evolves_to: [],
            },
          ],
        },
      ],
    },
  };
}

function mockFetchOk(data: unknown) {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => data,
  });
}

function mockFetchError(status = 500) {
  mockFetch.mockResolvedValueOnce({
    ok: false,
    status,
    statusText: 'Internal Server Error',
  });
}

describe('pokeapi - caching behavior', () => {
  beforeEach(() => {
    clearCache();
    mockFetch.mockReset();
  });

  describe('getPokemon', () => {
    it('fetches from API on cache miss and caches the result', async () => {
      mockFetchOk(makePokemonResponse(6));

      const result = await getPokemon(6);
      expect(result.id).toBe(6);
      expect(result.name).toBe('pokemon-6');
      expect(result.types).toEqual([{ name: 'fire', slot: 1 }]);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Second call should use cache (no additional fetch)
      const cached = await getPokemon(6);
      expect(cached).toEqual(result);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('serves stale cache on API error', async () => {
      // First call succeeds → caches
      mockFetchOk(makePokemonResponse(25));
      await getPokemon(25);

      // Expire cache by manipulating time
      vi.useFakeTimers();
      vi.advanceTimersByTime(25 * 60 * 60 * 1000); // 25 hours

      // API fails → should serve stale
      mockFetchError(500);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const result = await getPokemon(25);
      expect(result.id).toBe(25);
      expect(warnSpy).toHaveBeenCalled();

      warnSpy.mockRestore();
      vi.useRealTimers();
    });

    it('throws error when API fails and no cache exists', async () => {
      mockFetchError(500);

      await expect(getPokemon(999)).rejects.toThrow('PokeAPI request failed');
    });

    it('refetches after cache TTL expires', async () => {
      mockFetchOk(makePokemonResponse(1));
      await getPokemon(1);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Advance time past TTL
      vi.useFakeTimers();
      vi.advanceTimersByTime(25 * 60 * 60 * 1000);

      // Should fetch again
      mockFetchOk(makePokemonResponse(1));
      await getPokemon(1);
      expect(mockFetch).toHaveBeenCalledTimes(2);

      vi.useRealTimers();
    });
  });

  describe('searchPokemon', () => {
    it('fetches all names then filters by query', async () => {
      const listResponse = {
        count: 3,
        results: [
          { name: 'pikachu', url: 'https://pokeapi.co/api/v2/pokemon/25/' },
          { name: 'pidgey', url: 'https://pokeapi.co/api/v2/pokemon/16/' },
          { name: 'charmander', url: 'https://pokeapi.co/api/v2/pokemon/4/' },
        ],
      };
      mockFetchOk(listResponse);

      // Each matching result fetches its details
      mockFetchOk(makePokemonResponse(25));
      mockFetchOk(makePokemonResponse(16));

      const results = await searchPokemon('pi');
      expect(results).toHaveLength(2);
      expect(results[0].name).toBe('pokemon-25');
      expect(results[1].name).toBe('pokemon-16');
    });

    it('returns empty array for empty query', async () => {
      // Still needs to fetch the name list first
      mockFetchOk({
        count: 1,
        results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
      });

      const results = await searchPokemon('');
      expect(results).toHaveLength(0);
    });
  });

  describe('getEvolutionChain', () => {
    it('fetches species then evolution chain and flattens', async () => {
      mockFetchOk(makeSpeciesResponse(4));
      mockFetchOk(makeEvolutionChainResponse());

      const chain = await getEvolutionChain(4);
      expect(chain).toHaveLength(3);
      expect(chain[0]).toEqual({ id: 4, name: 'charmander', trigger: null, minLevel: null });
      expect(chain[1]).toEqual({ id: 5, name: 'charmeleon', trigger: 'level-up', minLevel: 16 });
      expect(chain[2]).toEqual({ id: 6, name: 'charizard', trigger: 'level-up', minLevel: 36 });
    });
  });

  describe('getTypeEffectiveness', () => {
    it('fetches all 18 types and returns effectiveness map', async () => {
      // Mock 18 type responses
      const typeNames = [
        'normal',
        'fire',
        'water',
        'electric',
        'grass',
        'ice',
        'fighting',
        'poison',
        'ground',
        'flying',
        'psychic',
        'bug',
        'rock',
        'ghost',
        'dragon',
        'dark',
        'steel',
        'fairy',
      ];
      for (const name of typeNames) {
        mockFetchOk(makeTypeResponse(name));
      }

      const chart = await getTypeEffectiveness();
      expect(Object.keys(chart)).toHaveLength(18);
      expect(chart.fire.doubleDamageTo).toContain('grass');
      expect(chart.fire.halfDamageTo).toContain('water');
      expect(chart.fire.noDamageTo).toContain('dragon');
    });
  });

  describe('clearCache', () => {
    it('clears all cached data forcing a refetch', async () => {
      mockFetchOk(makePokemonResponse(1));
      await getPokemon(1);
      expect(mockFetch).toHaveBeenCalledTimes(1);

      clearCache();

      mockFetchOk(makePokemonResponse(1));
      await getPokemon(1);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });
});
