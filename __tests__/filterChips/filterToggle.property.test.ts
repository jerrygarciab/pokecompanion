/**
 * Feature: pokedex-filter-redesign, Property 4: Filter toggle state transitions
 *
 * For any category (type, generation, ability) and any chip value in that category,
 * toggling (pressing) the chip SHALL produce the following state transitions:
 * - If the chip was inactive → it becomes active (value is set)
 * - If the chip was already active → it becomes inactive (category value becomes null)
 * - If a different chip in the same category was active → it becomes inactive and the
 *   pressed chip becomes active (swap)
 *
 * Also verifies: other categories remain unchanged after a toggle.
 *
 * Minimum 100 iterations.
 *
 * **Validates: Requirements 5.1, 5.2, 5.3, 5.5**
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
  Platform: { OS: 'web' },
}));

// Mock hooks and sub-components that FilterChips.tsx imports
vi.mock('../../hooks/useBreakpoint', () => ({
  useBreakpoint: () => ({ isDesktop: false }),
}));

vi.mock('../../components/FilterRow', () => ({
  FilterRow: 'FilterRow',
}));

vi.mock('../../components/TypeChip', () => ({
  TypeChip: 'TypeChip',
}));

vi.mock('../../components/AbilitySearchInput', () => ({
  AbilitySearchInput: 'AbilitySearchInput',
}));

import { handleFilterPress, ActiveFilters } from '../../components/FilterChips';

// Valid values for each category (matching FilterChips.tsx constants)
const typeValues = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice',
  'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
  'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
];

const generationValues = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

const abilityValues = [
  'intimidate', 'levitate', 'sturdy', 'drizzle', 'drought',
  'sand-stream', 'snow-warning', 'protean', 'adaptability',
];

// Arbitraries
const typeArb = fc.constantFrom(...typeValues);
const genArb = fc.constantFrom(...generationValues);
const abilityArb = fc.constantFrom(...abilityValues);

const categoryArb = fc.constantFrom<'type' | 'generation' | 'ability'>('type', 'generation', 'ability');

/** Generate value appropriate for a given category */
function valueArbForCategory(category: 'type' | 'generation' | 'ability') {
  switch (category) {
    case 'type': return typeArb;
    case 'generation': return genArb;
    case 'ability': return abilityArb;
  }
}

/** Arbitrary ActiveFilters state: each category is null or a valid value */
const activeFiltersArb: fc.Arbitrary<ActiveFilters> = fc.record({
  type: fc.option(typeArb, { nil: null }),
  generation: fc.option(genArb, { nil: null }),
  ability: fc.option(abilityArb, { nil: null }),
});

describe('Property 4: Filter toggle state transitions', () => {
  it('inactive→active: pressing an inactive chip sets its value as the active filter', () => {
    fc.assert(
      fc.property(
        categoryArb,
        activeFiltersArb,
        (category, currentFilters) => {
          // Pick a value different from the current one to ensure chip is inactive
          const currentValue = currentFilters[category];
          const valuesForCategory = category === 'type' ? typeValues
            : category === 'generation' ? generationValues
            : abilityValues;
          const inactiveValues = valuesForCategory.filter((v) => v !== currentValue);
          if (inactiveValues.length === 0) return; // skip if impossible

          // Pick first inactive value deterministically
          const pressedValue = inactiveValues[0];
          const result = handleFilterPress(category, pressedValue, currentFilters);

          // The pressed chip should become active
          expect(result[category]).toBe(pressedValue);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('active→inactive: pressing an already-active chip deselects it (sets to null)', () => {
    fc.assert(
      fc.property(
        categoryArb,
        activeFiltersArb,
        (category, baseFilters) => {
          const valuesForCategory = category === 'type' ? typeValues
            : category === 'generation' ? generationValues
            : abilityValues;
          // Ensure the category has an active value
          const activeValue = valuesForCategory[0];
          const currentFilters: ActiveFilters = { ...baseFilters, [category]: activeValue };

          const result = handleFilterPress(category, activeValue, currentFilters);

          // The category should be deselected (null)
          expect(result[category]).toBeNull();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('swap: pressing a different chip in a category that already has an active filter swaps to the new value', () => {
    fc.assert(
      fc.property(
        categoryArb,
        activeFiltersArb,
        (category, baseFilters) => {
          const valuesForCategory = category === 'type' ? typeValues
            : category === 'generation' ? generationValues
            : abilityValues;

          // Need at least 2 values to test swap
          if (valuesForCategory.length < 2) return;

          // Set one value as active
          const currentActive = valuesForCategory[0];
          const newPressed = valuesForCategory[1];
          const currentFilters: ActiveFilters = { ...baseFilters, [category]: currentActive };

          const result = handleFilterPress(category, newPressed, currentFilters);

          // The new value should now be active (swapped)
          expect(result[category]).toBe(newPressed);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('other categories remain unchanged after any toggle', () => {
    fc.assert(
      fc.property(
        categoryArb,
        activeFiltersArb,
        (category, currentFilters) => {
          const valuesForCategory = category === 'type' ? typeValues
            : category === 'generation' ? generationValues
            : abilityValues;
          const pressedValue = valuesForCategory[0];

          const result = handleFilterPress(category, pressedValue, currentFilters);

          // Other categories must not be affected
          const otherCategories = (['type', 'generation', 'ability'] as const).filter(
            (c) => c !== category,
          );
          for (const other of otherCategories) {
            expect(result[other]).toBe(currentFilters[other]);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('toggle is its own inverse when starting from null or same value: pressing twice restores original', () => {
    fc.assert(
      fc.property(
        categoryArb,
        activeFiltersArb,
        (category, baseFilters) => {
          const valuesForCategory = category === 'type' ? typeValues
            : category === 'generation' ? generationValues
            : abilityValues;
          const pressedValue = valuesForCategory[0];

          // Start with category set to null (chip is inactive)
          const nullFilters: ActiveFilters = { ...baseFilters, [category]: null };
          const afterFirst = handleFilterPress(category, pressedValue, nullFilters);
          const afterSecond = handleFilterPress(category, pressedValue, afterFirst);
          // Pressing an inactive chip twice: null → value → null
          expect(afterSecond[category]).toBeNull();

          // Start with category set to same value (chip is active)
          const activeFilters: ActiveFilters = { ...baseFilters, [category]: pressedValue };
          const afterFirstActive = handleFilterPress(category, pressedValue, activeFilters);
          const afterSecondActive = handleFilterPress(category, pressedValue, afterFirstActive);
          // Pressing an active chip twice: value → null → value
          expect(afterSecondActive[category]).toBe(pressedValue);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('result always contains all three category keys with valid values', () => {
    fc.assert(
      fc.property(
        categoryArb,
        activeFiltersArb,
        (category, currentFilters) => {
          const valuesForCategory = category === 'type' ? typeValues
            : category === 'generation' ? generationValues
            : abilityValues;
          const pressedValue = valuesForCategory[0];

          const result = handleFilterPress(category, pressedValue, currentFilters);

          // Result must have all three keys
          expect(result).toHaveProperty('type');
          expect(result).toHaveProperty('generation');
          expect(result).toHaveProperty('ability');

          // Each value must be null or a string
          for (const key of ['type', 'generation', 'ability'] as const) {
            expect(result[key] === null || typeof result[key] === 'string').toBe(true);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
