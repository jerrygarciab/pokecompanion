/**
 * Property 4: Pokémon search and filter correctness
 *
 * For any Pokémon dataset, search query, and combination of active filters
 * (type, generation, ability):
 * 1. Every Pokémon in the result set has a name containing the search query (case-insensitive)
 * 2. Every Pokémon in the result set matches ALL active filter criteria
 * 3. No Pokémon matching all criteria is excluded from the results
 *
 * **Validates: Requirements 2.2, 2.3**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import type { FilterablePokemon, PokemonFilters } from '../../lib/pokemonFilter';
import { filterPokemon } from '../../lib/pokemonFilter';

// --- Generators ---

const POKEMON_TYPES = [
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

const ABILITIES = [
  'intimidate',
  'levitate',
  'sturdy',
  'drizzle',
  'drought',
  'sand-stream',
  'snow-warning',
  'protean',
  'adaptability',
  'overgrow',
  'blaze',
  'torrent',
  'swift-swim',
  'chlorophyll',
];

const pokemonTypeArb = fc.record({
  name: fc.constantFrom(...POKEMON_TYPES),
  slot: fc.constantFrom(1, 2),
});

const pokemonArb: fc.Arbitrary<FilterablePokemon> = fc.record({
  id: fc.integer({ min: 1, max: 1025 }),
  name: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), {
    minLength: 3,
    maxLength: 12,
  }),
  types: fc.array(pokemonTypeArb, { minLength: 1, maxLength: 2 }),
  generation: fc.integer({ min: 1, max: 9 }),
  abilities: fc.array(fc.constantFrom(...ABILITIES), { minLength: 1, maxLength: 3 }),
});

const pokemonDatasetArb = fc.array(pokemonArb, { minLength: 1, maxLength: 30 });

/**
 * Generate a search query that is a substring of one of the Pokémon names in the dataset.
 * This ensures we get meaningful results (not always empty).
 */
function searchQueryFromDataset(dataset: FilterablePokemon[]): fc.Arbitrary<string> {
  return fc.nat({ max: dataset.length - 1 }).chain((idx) => {
    const name = dataset[idx].name;
    return fc.nat({ max: Math.max(0, name.length - 1) }).chain((start) => {
      return fc.nat({ max: name.length - start }).map((len) => {
        return name.substring(start, start + Math.max(1, len));
      });
    });
  });
}

const filtersArb: fc.Arbitrary<PokemonFilters> = fc.record({
  searchQuery: fc.oneof(
    fc.constant(''),
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'), { minLength: 1, maxLength: 5 }),
  ),
  type: fc.oneof(fc.constant(null), fc.constantFrom(...POKEMON_TYPES)),
  generation: fc.oneof(
    fc.constant(null),
    fc.constantFrom('1', '2', '3', '4', '5', '6', '7', '8', '9'),
  ),
  ability: fc.oneof(fc.constant(null), fc.constantFrom(...ABILITIES)),
});

// --- Tests ---

describe('Property 4: Pokémon search and filter correctness', () => {
  it('every result has a name containing the search query (case-insensitive)', () => {
    fc.assert(
      fc.property(pokemonDatasetArb, filtersArb, (dataset, filters) => {
        const results = filterPokemon(dataset, filters);
        const query = filters.searchQuery.toLowerCase();

        for (const pokemon of results) {
          if (query) {
            expect(pokemon.name.toLowerCase()).toContain(query);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('every result matches ALL active type filter criteria', () => {
    fc.assert(
      fc.property(pokemonDatasetArb, filtersArb, (dataset, filters) => {
        const results = filterPokemon(dataset, filters);

        for (const pokemon of results) {
          if (filters.type) {
            const hasType = pokemon.types.some(
              (t) => t.name.toLowerCase() === filters.type!.toLowerCase(),
            );
            expect(hasType).toBe(true);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('every result matches the active generation filter', () => {
    fc.assert(
      fc.property(pokemonDatasetArb, filtersArb, (dataset, filters) => {
        const results = filterPokemon(dataset, filters);

        for (const pokemon of results) {
          if (filters.generation) {
            expect(String(pokemon.generation)).toBe(filters.generation);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('every result matches the active ability filter', () => {
    fc.assert(
      fc.property(pokemonDatasetArb, filtersArb, (dataset, filters) => {
        const results = filterPokemon(dataset, filters);

        for (const pokemon of results) {
          if (filters.ability) {
            const hasAbility = pokemon.abilities?.some(
              (a) => a.toLowerCase() === filters.ability!.toLowerCase(),
            );
            expect(hasAbility).toBe(true);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('no Pokémon matching all criteria is excluded from the results (completeness)', () => {
    fc.assert(
      fc.property(pokemonDatasetArb, filtersArb, (dataset, filters) => {
        const results = filterPokemon(dataset, filters);
        const resultIds = new Set(results.map((p) => p.id));
        const query = filters.searchQuery.toLowerCase();

        for (const pokemon of dataset) {
          const matchesQuery = !query || pokemon.name.toLowerCase().includes(query);
          const matchesType =
            !filters.type ||
            pokemon.types.some((t) => t.name.toLowerCase() === filters.type!.toLowerCase());
          const matchesGeneration =
            !filters.generation || String(pokemon.generation) === filters.generation;
          const matchesAbility =
            !filters.ability ||
            (pokemon.abilities?.some((a) => a.toLowerCase() === filters.ability!.toLowerCase()) ??
              false);

          if (matchesQuery && matchesType && matchesGeneration && matchesAbility) {
            expect(resultIds.has(pokemon.id)).toBe(true);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it('with a search query derived from a name in the dataset, results always include that Pokémon if it matches filters', () => {
    fc.assert(
      fc.property(
        pokemonDatasetArb.chain((dataset) =>
          searchQueryFromDataset(dataset).map((query) => ({ dataset, query })),
        ),
        ({ dataset, query }) => {
          // Apply only the search query, no other filters
          const filters: PokemonFilters = {
            searchQuery: query,
            type: null,
            generation: null,
            ability: null,
          };
          const results = filterPokemon(dataset, filters);

          // Every Pokémon whose name contains the query must be in results
          const expected = dataset.filter((p) =>
            p.name.toLowerCase().includes(query.toLowerCase()),
          );
          expect(results.length).toBe(expected.length);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('empty search query and no filters returns the full dataset', () => {
    fc.assert(
      fc.property(pokemonDatasetArb, (dataset) => {
        const filters: PokemonFilters = {
          searchQuery: '',
          type: null,
          generation: null,
          ability: null,
        };
        const results = filterPokemon(dataset, filters);
        expect(results.length).toBe(dataset.length);
      }),
      { numRuns: 100 },
    );
  });

  it('filter results are always a subset of the input dataset', () => {
    fc.assert(
      fc.property(pokemonDatasetArb, filtersArb, (dataset, filters) => {
        const results = filterPokemon(dataset, filters);
        expect(results.length).toBeLessThanOrEqual(dataset.length);
        for (const result of results) {
          expect(dataset).toContain(result);
        }
      }),
      { numRuns: 200 },
    );
  });
});
