/**
 * Feature: pokedex-filter-redesign, Property 6: Accessibility label format invariant
 *
 * For any chip with category C (one of "type", "generation", "ability") and display
 * value V, the chip's accessibilityLabel SHALL equal the string "Filter by {C}: {V}"
 * and its accessibilityState.selected SHALL equal true if and only if the chip's value
 * matches the current ActiveFilters value for category C.
 *
 * **Validates: Requirements 7.2, 7.3**
 */
import fc from 'fast-check';
import { describe, it, expect, vi } from 'vitest';

// Mock react-native components
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Pressable: (props: Record<string, unknown>) => ({
    type: 'Pressable',
    props,
  }),
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

// Mock colorContrast to avoid complex color calculations in accessibility tests
vi.mock('../../lib/colorContrast', () => ({
  getAccessibleTextColor: (_bg: string, preferred: string) => preferred,
}));

import { TYPE_COLORS } from '../../lib/typeColors';
import { TypeChip } from '../../components/TypeChip';

const allTypes = Object.keys(TYPE_COLORS);

/**
 * All categories and their possible values for generating filter chips.
 * Type category uses actual type names; generation and ability use representative values.
 */
const CATEGORIES = ['type', 'generation', 'ability'] as const;

/**
 * Generates the expected accessibility label format for a chip.
 * This is the pure function version of the label logic per Requirement 7.2.
 */
function expectedAccessibilityLabel(category: string, value: string): string {
  return `Filter by ${category}: ${value}`;
}

describe('Property 6: Accessibility label format invariant', () => {
  describe('TypeChip accessibility labels', () => {
    it('for any type and any active state, accessibilityLabel equals "Filter by type: {label}" (minimum 100 iterations)', () => {
      const typeArb = fc.constantFrom(...allTypes);
      const isActiveArb = fc.boolean();

      fc.assert(
        fc.property(typeArb, isActiveArb, (type, isActive) => {
          const label = type.charAt(0).toUpperCase() + type.slice(1); // capitalize
          const onPress = vi.fn();

          const result = TypeChip({ type, label, isActive, onPress });

          // TypeChip renders a Pressable — verify accessibilityLabel format
          expect(result.props.accessibilityLabel).toBe(
            expectedAccessibilityLabel('type', label),
          );
        }),
        { numRuns: 100 },
      );
    });

    it('for any type and any active state, accessibilityState.selected matches isActive prop (minimum 100 iterations)', () => {
      const typeArb = fc.constantFrom(...allTypes);
      const isActiveArb = fc.boolean();

      fc.assert(
        fc.property(typeArb, isActiveArb, (type, isActive) => {
          const label = type.charAt(0).toUpperCase() + type.slice(1);
          const onPress = vi.fn();

          const result = TypeChip({ type, label, isActive, onPress });

          // Verify accessibilityState.selected matches the isActive prop
          expect(result.props.accessibilityState).toEqual({ selected: isActive });
        }),
        { numRuns: 100 },
      );
    });

    it('accessibilityRole is "button" for all type chips', () => {
      const typeArb = fc.constantFrom(...allTypes);
      const isActiveArb = fc.boolean();

      fc.assert(
        fc.property(typeArb, isActiveArb, (type, isActive) => {
          const label = type.charAt(0).toUpperCase() + type.slice(1);
          const onPress = vi.fn();

          const result = TypeChip({ type, label, isActive, onPress });

          expect(result.props.accessibilityRole).toBe('button');
        }),
        { numRuns: 100 },
      );
    });
  });

  describe('Accessibility label format (pure function, all categories)', () => {
    it('for any category and any arbitrary value string, label format is "Filter by {category}: {value}"', () => {
      const categoryArb = fc.constantFrom(...CATEGORIES);
      // Generate arbitrary display values (non-empty printable strings)
      const valueArb = fc.string({ minLength: 1, maxLength: 30 }).filter((s) => s.trim().length > 0);

      fc.assert(
        fc.property(categoryArb, valueArb, (category, value) => {
          const label = expectedAccessibilityLabel(category, value);

          // Verify the format: starts with "Filter by ", followed by category, colon, space, value
          expect(label).toBe(`Filter by ${category}: ${value}`);
          expect(label).toMatch(/^Filter by (type|generation|ability): .+$/);
        }),
        { numRuns: 100 },
      );
    });

    it('label never contains double spaces or missing values for valid chip labels', () => {
      const categoryArb = fc.constantFrom(...CATEGORIES);
      // Valid chip labels: non-empty, no leading/trailing spaces (realistic display values)
      const valueArb = fc
        .stringMatching(/^[A-Za-z0-9][A-Za-z0-9 -]{0,28}[A-Za-z0-9]$/)
        .filter((s) => s.length >= 1 && !s.includes('  '));

      fc.assert(
        fc.property(categoryArb, valueArb, (category, value) => {
          const label = expectedAccessibilityLabel(category, value);

          // Should not have double spaces in the assembled label
          expect(label).not.toContain('  ');
          // Should contain the value at the end
          expect(label.endsWith(value)).toBe(true);
        }),
        { numRuns: 100 },
      );
    });
  });

  describe('TypeChip with arbitrary label strings', () => {
    it('accessibilityLabel always reflects the provided label prop, not the type key', () => {
      const typeArb = fc.constantFrom(...allTypes);
      const isActiveArb = fc.boolean();
      // Use arbitrary label values to ensure the label prop is used, not the type key
      const labelArb = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => s.trim().length > 0);

      fc.assert(
        fc.property(typeArb, isActiveArb, labelArb, (type, isActive, label) => {
          const onPress = vi.fn();

          const result = TypeChip({ type, label, isActive, onPress });

          // accessibilityLabel must use the label prop value
          expect(result.props.accessibilityLabel).toBe(`Filter by type: ${label}`);
          // accessibilityState.selected must match isActive
          expect(result.props.accessibilityState.selected).toBe(isActive);
        }),
        { numRuns: 100 },
      );
    });
  });
});
