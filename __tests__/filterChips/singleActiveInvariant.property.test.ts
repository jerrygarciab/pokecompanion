/**
 * Feature: pokedex-filter-redesign, Property 5: Single active filter per category invariant
 *
 * For any sequence of chip toggle interactions across all three categories, the
 * resulting ActiveFilters state SHALL have at most one non-null value per category
 * at all times. That is, after any interaction, `activeFilters.type` is either null
 * or exactly one type value, and the same for generation and ability.
 *
 * Minimum 100 iterations with sequences of 1-50 random toggle actions.
 *
 * **Validates: Requirements 5.4**
 */
import fc from 'fast-check';
import { describe, it, expect, vi } from 'vitest';

// Mock react-native since FilterChips.tsx imports from it
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

import { handleFilterPress, ActiveFilters } from '../../components/FilterChips';

/** Representative type values for testing */
const TYPE_VALUES = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
];

/** Representative generation values */
const GENERATION_VALUES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** Representative ability values */
const ABILITY_VALUES = [
  'intimidate', 'levitate', 'sturdy', 'drizzle', 'drought',
  'sand-stream', 'snow-warning', 'protean', 'adaptability',
  'mold-breaker', 'regenerator', 'magic-guard',
];

const CATEGORIES = ['type', 'generation', 'ability'] as const;

type Category = (typeof CATEGORIES)[number];

interface ToggleAction {
  category: Category;
  value: string;
}

/**
 * Arbitrary generator for a single toggle action.
 * Produces a category and a value appropriate for that category.
 */
const toggleActionArb: fc.Arbitrary<ToggleAction> = fc.oneof(
  fc.constantFrom(...TYPE_VALUES).map((value) => ({ category: 'type' as Category, value })),
  fc.constantFrom(...GENERATION_VALUES).map((value) => ({ category: 'generation' as Category, value })),
  fc.constantFrom(...ABILITY_VALUES).map((value) => ({ category: 'ability' as Category, value })),
);

/**
 * Asserts the single active filter invariant:
 * Each category field is either null or exactly one string value.
 * (The type system enforces this structurally, but we verify at runtime
 * that the function never produces arrays, objects, or other invalid states.)
 */
function assertSingleActivePerCategory(filters: ActiveFilters): void {
  // type must be null or a single string
  expect(filters.type === null || typeof filters.type === 'string').toBe(true);
  // generation must be null or a single string
  expect(filters.generation === null || typeof filters.generation === 'string').toBe(true);
  // ability must be null or a single string
  expect(filters.ability === null || typeof filters.ability === 'string').toBe(true);
}

const INITIAL_FILTERS: ActiveFilters = { type: null, generation: null, ability: null };

describe('Property 5: Single active filter per category invariant', () => {
  it('for any sequence of 1-50 toggle actions, at most one non-null value per category holds after EACH step (minimum 100 iterations)', () => {
    const actionsArb = fc.array(toggleActionArb, { minLength: 1, maxLength: 50 });

    fc.assert(
      fc.property(actionsArb, (actions) => {
        let filters: ActiveFilters = { ...INITIAL_FILTERS };

        for (const action of actions) {
          filters = handleFilterPress(action.category, action.value, filters);

          // After EACH action, the invariant must hold
          assertSingleActivePerCategory(filters);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('toggling the same category multiple times never results in multiple active values', () => {
    // Generate a sequence where all actions target the same category
    const categoryArb = fc.constantFrom(...CATEGORIES);
    const sequenceLengthArb = fc.integer({ min: 2, max: 50 });

    fc.assert(
      fc.property(categoryArb, sequenceLengthArb, (category, length) => {
        const values =
          category === 'type' ? TYPE_VALUES :
          category === 'generation' ? GENERATION_VALUES :
          ABILITY_VALUES;

        let filters: ActiveFilters = { ...INITIAL_FILTERS };

        for (let i = 0; i < length; i++) {
          const value = values[i % values.length];
          filters = handleFilterPress(category, value, filters);

          // Invariant: at most one active per category after each step
          assertSingleActivePerCategory(filters);

          // Additionally: the OTHER categories remain unchanged from their prior state
          // (since we only press within one category, the other two stay as they were)
          if (category !== 'type') {
            expect(filters.type).toBeNull();
          }
          if (category !== 'generation') {
            expect(filters.generation).toBeNull();
          }
          if (category !== 'ability') {
            expect(filters.ability).toBeNull();
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('interleaved actions across all categories maintain invariant', () => {
    // Generate actions that cycle across categories to stress cross-category interactions
    const actionsArb = fc.array(toggleActionArb, { minLength: 3, maxLength: 50 });

    fc.assert(
      fc.property(actionsArb, (actions) => {
        let filters: ActiveFilters = { ...INITIAL_FILTERS };

        for (const action of actions) {
          const prevFilters = { ...filters };
          filters = handleFilterPress(action.category, action.value, filters);

          // Single active per category invariant
          assertSingleActivePerCategory(filters);

          // Cross-category isolation: changing one category must not affect others
          for (const cat of CATEGORIES) {
            if (cat !== action.category) {
              expect(filters[cat]).toBe(prevFilters[cat]);
            }
          }
        }
      }),
      { numRuns: 100 },
    );
  });

  it('starting from non-null initial state, invariant still holds after sequences', () => {
    // Start from an arbitrary non-empty initial state
    const initialTypeArb = fc.option(fc.constantFrom(...TYPE_VALUES), { nil: null });
    const initialGenArb = fc.option(fc.constantFrom(...GENERATION_VALUES), { nil: null });
    const initialAbilityArb = fc.option(fc.constantFrom(...ABILITY_VALUES), { nil: null });
    const actionsArb = fc.array(toggleActionArb, { minLength: 1, maxLength: 50 });

    fc.assert(
      fc.property(
        initialTypeArb,
        initialGenArb,
        initialAbilityArb,
        actionsArb,
        (initialType, initialGen, initialAbility, actions) => {
          let filters: ActiveFilters = {
            type: initialType,
            generation: initialGen,
            ability: initialAbility,
          };

          // Verify initial state satisfies invariant
          assertSingleActivePerCategory(filters);

          for (const action of actions) {
            filters = handleFilterPress(action.category, action.value, filters);
            assertSingleActivePerCategory(filters);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
