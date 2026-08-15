/**
 * Feature: pokedex-filter-redesign, Property 3: Ability search filter correctness
 *
 * For any ability list and any query string of 2 or more characters, the filtered
 * results SHALL satisfy:
 * (a) every result contains the query as a case-insensitive substring,
 * (b) no ability in the source list that contains the query is excluded from the
 *     untruncated results,
 * (c) the returned list contains at most 10 items.
 *
 * Minimum 100 iterations using fast-check arbitrary strings and ability lists.
 *
 * **Validates: Requirements 4.2, 4.3**
 */
import fc from 'fast-check';
import { describe, it, expect, vi } from 'vitest';

// Mock react-native since AbilitySearchInput.tsx imports from it
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
  Platform: { OS: 'web' },
}));

// Mock @tanstack/react-query since the module imports useQuery
vi.mock('@tanstack/react-query', () => ({
  useQuery: vi.fn(() => ({ data: [] })),
}));

// Mock the AutocompleteDropdown component
vi.mock('../../components/AutocompleteDropdown', () => ({
  AutocompleteDropdown: 'AutocompleteDropdown',
}));

import { filterAbilities } from '../../components/AbilitySearchInput';

/**
 * Arbitrary generator for ability names: lowercase alphabetic strings with optional hyphens,
 * mimicking real Pokémon ability slugs (e.g., "sand-stream", "mold-breaker").
 */
const abilityNameArb = fc
  .array(
    fc.stringMatching(/^[a-z]{1,10}$/),
    { minLength: 1, maxLength: 3 },
  )
  .map((parts) => parts.join('-'));

/**
 * Arbitrary generator for ability lists (1 to 300 items).
 */
const abilityListArb = fc.array(abilityNameArb, { minLength: 1, maxLength: 300 });

/**
 * Arbitrary generator for search queries (2+ characters, lowercase with optional hyphens).
 * Uses short strings to maximize the chance of matches in generated ability lists.
 */
const queryArb = fc.stringMatching(/^[a-z][a-z-]{1,8}$/);

describe('Property 3: Ability search filter correctness', () => {
  it('(a) every result contains the query as a case-insensitive substring (minimum 100 iterations)', () => {
    fc.assert(
      fc.property(abilityListArb, queryArb, (abilities, query) => {
        const results = filterAbilities(abilities, query);
        const normalizedQuery = query.toLowerCase();

        for (const result of results) {
          expect(result.toLowerCase()).toContain(normalizedQuery);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('(b) no qualifying ability is excluded from untruncated results (minimum 100 iterations)', () => {
    fc.assert(
      fc.property(abilityListArb, queryArb, (abilities, query) => {
        const results = filterAbilities(abilities, query);
        const normalizedQuery = query.toLowerCase();

        // Compute all abilities that should match (the untruncated set)
        const allMatching = abilities.filter((name) =>
          name.toLowerCase().includes(normalizedQuery),
        );

        // Every result must come from the matching set
        for (const result of results) {
          expect(allMatching).toContain(result);
        }

        // The results should be the first N items of allMatching (where N = min(10, allMatching.length))
        // This verifies no qualifying ability is excluded before the truncation point
        const expectedTruncated = allMatching.slice(0, 10);
        expect(results).toEqual(expectedTruncated);
      }),
      { numRuns: 100 },
    );
  });

  it('(c) at most 10 items are returned (minimum 100 iterations)', () => {
    fc.assert(
      fc.property(abilityListArb, queryArb, (abilities, query) => {
        const results = filterAbilities(abilities, query);

        expect(results.length).toBeLessThanOrEqual(10);
      }),
      { numRuns: 100 },
    );
  });

  it('queries shorter than 2 characters always return empty results', () => {
    const shortQueryArb = fc.string({ minLength: 0, maxLength: 1 });

    fc.assert(
      fc.property(abilityListArb, shortQueryArb, (abilities, query) => {
        const results = filterAbilities(abilities, query);
        expect(results).toEqual([]);
      }),
      { numRuns: 100 },
    );
  });

  it('filter is case-insensitive: mixed-case queries match lowercase ability names (minimum 100 iterations)', () => {
    // Generate queries with mixed case to verify case-insensitivity
    const mixedCaseQueryArb = queryArb.map((q) =>
      q
        .split('')
        .map((c, i) => (i % 2 === 0 ? c.toUpperCase() : c))
        .join(''),
    );

    fc.assert(
      fc.property(abilityListArb, mixedCaseQueryArb, (abilities, query) => {
        // Only test with 2+ char queries
        if (query.length < 2) return;

        const results = filterAbilities(abilities, query);
        const normalizedQuery = query.toLowerCase();

        // All results should still match case-insensitively
        for (const result of results) {
          expect(result.toLowerCase()).toContain(normalizedQuery);
        }

        // Verify same results as the lowercase equivalent
        const lowercaseResults = filterAbilities(abilities, query.toLowerCase());
        expect(results).toEqual(lowercaseResults);
      }),
      { numRuns: 100 },
    );
  });
});
