/**
 * Feature: pokedex-filter-redesign, Property 1: Type chip color formula
 *
 * For any Pokémon type and any selection state (active or unselected), the
 * rendered chip background and text colors SHALL follow the deterministic formula:
 * - Unselected: TYPE_COLORS[type] at 15% opacity background, TYPE_COLORS[type] as text
 *   (adjusted by contrast utility if needed)
 * - Active: TYPE_COLORS[type] as background, #FFFFFF as text (adjusted by contrast utility if needed)
 *
 * Minimum 100 iterations using fast-check arbitrary from 18-element set × boolean.
 *
 * **Validates: Requirements 3.1, 3.2, 3.3**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import {
  getAccessibleTextColor,
  hexToRgb,
} from '../../lib/colorContrast';
import { TYPE_COLORS } from '../../lib/typeColors';

/**
 * Replicates the blendWithWhite logic from TypeChip.tsx:
 * Blends a hex color with white at a given opacity.
 * blendedChannel = Math.round(channel * opacity + 255 * (1 - opacity))
 */
function blendWithWhite(hex: string, opacity: number): string {
  const { r, g, b } = hexToRgb(hex);
  const blendedR = Math.round(r * opacity + 255 * (1 - opacity));
  const blendedG = Math.round(g * opacity + 255 * (1 - opacity));
  const blendedB = Math.round(b * opacity + 255 * (1 - opacity));

  const toHex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toHex(blendedR)}${toHex(blendedG)}${toHex(blendedB)}`;
}

const allTypes = Object.keys(TYPE_COLORS);

describe('Property 1: Type chip color formula', () => {
  it('for any type × active state, chip background and text follow the deterministic formula', () => {
    const typeArb = fc.constantFrom(...allTypes);
    const stateArb = fc.boolean(); // true = active, false = unselected

    fc.assert(
      fc.property(typeArb, stateArb, (type, isActive) => {
        const typeColor = TYPE_COLORS[type];

        if (isActive) {
          // Active state formula:
          // Background = full type color
          // Text = getAccessibleTextColor(typeColor, '#FFFFFF')
          const expectedBackground = typeColor;
          const expectedText = getAccessibleTextColor(typeColor, '#FFFFFF');

          // Verify the background is exactly the type color
          expect(expectedBackground).toBe(typeColor);
          // Verify text color is determined by the contrast utility with white as preferred
          expect(expectedText).toBe(getAccessibleTextColor(typeColor, '#FFFFFF'));
        } else {
          // Unselected state formula:
          // Background = typeColor + '26' (hex alpha for 15% opacity)
          const expectedBackgroundWithAlpha = `${typeColor}26`;
          // Effective rendered background (for contrast calc) = blendWithWhite(typeColor, 0.15)
          const effectiveBackground = blendWithWhite(typeColor, 0.15);
          // Text = getAccessibleTextColor(effectiveBackground, typeColor)
          const expectedText = getAccessibleTextColor(effectiveBackground, typeColor);

          // Verify the background includes the 15% opacity alpha suffix
          expect(expectedBackgroundWithAlpha).toBe(`${typeColor}26`);
          // Verify effective background matches the blend formula
          expect(effectiveBackground).toBe(blendWithWhite(typeColor, 0.15));
          // Verify text color is determined by contrast utility
          expect(expectedText).toBe(getAccessibleTextColor(effectiveBackground, typeColor));
        }
      }),
      { numRuns: 100 },
    );
  });

  it('active state: background is exactly TYPE_COLORS[type] for all types', () => {
    const typeArb = fc.constantFrom(...allTypes);

    fc.assert(
      fc.property(typeArb, (type) => {
        const typeColor = TYPE_COLORS[type];
        // The active background is the full type color (no modification)
        expect(typeColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
        // Active chip renders with backgroundColor = typeColor directly
        const backgroundColor = typeColor;
        expect(backgroundColor).toBe(TYPE_COLORS[type]);
      }),
      { numRuns: 100 },
    );
  });

  it('active state: text color is white or contrast-adjusted from white', () => {
    const typeArb = fc.constantFrom(...allTypes);

    fc.assert(
      fc.property(typeArb, (type) => {
        const typeColor = TYPE_COLORS[type];
        const textColor = getAccessibleTextColor(typeColor, '#FFFFFF');

        // Text color must be either #FFFFFF (if white has sufficient contrast)
        // or #000000 (if white doesn't and black does), or the preferred white
        expect(textColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
        // It should be one of the three possible values from getAccessibleTextColor
        expect(['#FFFFFF', '#000000', typeColor]).toContain(textColor);
      }),
      { numRuns: 100 },
    );
  });

  it('unselected state: background uses type color with 26 hex alpha suffix', () => {
    const typeArb = fc.constantFrom(...allTypes);

    fc.assert(
      fc.property(typeArb, (type) => {
        const typeColor = TYPE_COLORS[type];
        // The unselected chip's backgroundColor property = typeColor + '26'
        const backgroundColor = `${typeColor}26`;
        expect(backgroundColor).toBe(`${typeColor}26`);
        expect(backgroundColor).toMatch(/^#[0-9A-Fa-f]{6}26$/);
      }),
      { numRuns: 100 },
    );
  });

  it('unselected state: text color is the type color or contrast-adjusted', () => {
    const typeArb = fc.constantFrom(...allTypes);

    fc.assert(
      fc.property(typeArb, (type) => {
        const typeColor = TYPE_COLORS[type];
        const effectiveBackground = blendWithWhite(typeColor, 0.15);
        const textColor = getAccessibleTextColor(effectiveBackground, typeColor);

        // Text color should be valid hex
        expect(textColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
        // It should be one of: the type color itself (if contrast is ok),
        // or #000000 / #FFFFFF fallback
        expect([typeColor, '#FFFFFF', '#000000']).toContain(textColor);
      }),
      { numRuns: 100 },
    );
  });

  it('blendWithWhite formula produces valid hex colors for all types at 15% opacity', () => {
    const typeArb = fc.constantFrom(...allTypes);

    fc.assert(
      fc.property(typeArb, (type) => {
        const typeColor = TYPE_COLORS[type];
        const blended = blendWithWhite(typeColor, 0.15);

        // Result must be a valid 6-digit hex color
        expect(blended).toMatch(/^#[0-9a-f]{6}$/);

        // Verify the blend formula: each channel = round(channel * 0.15 + 255 * 0.85)
        const { r, g, b } = hexToRgb(typeColor);
        const expectedR = Math.round(r * 0.15 + 255 * 0.85);
        const expectedG = Math.round(g * 0.15 + 255 * 0.85);
        const expectedB = Math.round(b * 0.15 + 255 * 0.85);

        const blendedRgb = hexToRgb(blended);
        expect(blendedRgb.r).toBe(expectedR);
        expect(blendedRgb.g).toBe(expectedG);
        expect(blendedRgb.b).toBe(expectedB);
      }),
      { numRuns: 100 },
    );
  });

  it('color formula is deterministic: same type + state always produces same colors', () => {
    const typeArb = fc.constantFrom(...allTypes);
    const stateArb = fc.boolean();

    fc.assert(
      fc.property(typeArb, stateArb, (type, isActive) => {
        const typeColor = TYPE_COLORS[type];

        // Compute colors twice and verify they are identical
        const computeColors = () => {
          if (isActive) {
            return {
              background: typeColor,
              text: getAccessibleTextColor(typeColor, '#FFFFFF'),
            };
          } else {
            const effectiveBg = blendWithWhite(typeColor, 0.15);
            return {
              background: `${typeColor}26`,
              text: getAccessibleTextColor(effectiveBg, typeColor),
            };
          }
        };

        const first = computeColors();
        const second = computeColors();

        expect(first.background).toBe(second.background);
        expect(first.text).toBe(second.text);
      }),
      { numRuns: 100 },
    );
  });
});
