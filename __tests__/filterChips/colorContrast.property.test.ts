/**
 * Feature: pokedex-filter-redesign, Property 2: Contrast ratio invariant
 *
 * For any type color from the TYPE_COLORS palette and for any chip state
 * (active or unselected), the contrast ratio between the rendered text color
 * and the rendered background color SHALL be at least 4.5:1, as computed by
 * the WCAG 2.1 relative luminance formula.
 *
 * Exhaustive over all 36 combinations (18 types × 2 states).
 *
 * **Validates: Requirements 3.4, 3.5**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import {
  contrastRatio,
  getAccessibleTextColor,
  hexToRgb,
} from '../../lib/colorContrast';
import { TYPE_COLORS } from '../../lib/typeColors';

const WCAG_AA_MIN_CONTRAST = 4.5;

/**
 * Computes the effective background color when a foreground color is rendered
 * at a given opacity on top of a white (#FFFFFF) background.
 *
 * Formula: effectiveChannel = 255 + (fgChannel - 255) * opacity
 */
function blendWithWhite(hex: string, opacity: number): string {
  const { r, g, b } = hexToRgb(hex);
  const blendedR = Math.round(255 + (r - 255) * opacity);
  const blendedG = Math.round(255 + (g - 255) * opacity);
  const blendedB = Math.round(255 + (b - 255) * opacity);

  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(blendedR)}${toHex(blendedG)}${toHex(blendedB)}`;
}

const allTypes = Object.keys(TYPE_COLORS);

describe('Property 2: Contrast ratio invariant', () => {
  it('all 18 type colors × 2 states meet WCAG AA 4.5:1 minimum contrast', () => {
    // Use fast-check to iterate over all type × state combinations exhaustively
    const typeArb = fc.constantFrom(...allTypes);
    const stateArb = fc.boolean(); // true = active, false = unselected

    fc.assert(
      fc.property(typeArb, stateArb, (type, isActive) => {
        const typeColor = TYPE_COLORS[type];

        let backgroundColor: string;
        let textColor: string;

        if (isActive) {
          // Active state: full type color as background, white text adjusted for contrast
          backgroundColor = typeColor;
          textColor = getAccessibleTextColor(typeColor, '#FFFFFF');
        } else {
          // Unselected state: type color at 15% opacity on white background,
          // preferred text is the type color, adjusted for contrast per Req 3.5
          backgroundColor = blendWithWhite(typeColor, 0.15);
          textColor = getAccessibleTextColor(backgroundColor, typeColor);
        }

        const ratio = contrastRatio(textColor, backgroundColor);

        expect(ratio).toBeGreaterThanOrEqual(WCAG_AA_MIN_CONTRAST);
      }),
      { numRuns: 200 }, // Well over the 36 exhaustive combinations to ensure coverage
    );
  });

  it('active state: every type color background has text with >= 4.5:1 contrast', () => {
    // Exhaustive check for all 18 types in active state
    for (const type of allTypes) {
      const typeColor = TYPE_COLORS[type];
      const backgroundColor = typeColor;
      const textColor = getAccessibleTextColor(typeColor, '#FFFFFF');
      const ratio = contrastRatio(textColor, backgroundColor);

      expect(
        ratio,
        `Active ${type} (bg: ${backgroundColor}, text: ${textColor}) ratio ${ratio.toFixed(2)}`,
      ).toBeGreaterThanOrEqual(WCAG_AA_MIN_CONTRAST);
    }
  });

  it('unselected state: every type color text on 15% opacity background has >= 4.5:1 contrast', () => {
    // Exhaustive check for all 18 types in unselected state
    // Per Req 3.5, text color is adjusted if needed to meet contrast
    for (const type of allTypes) {
      const typeColor = TYPE_COLORS[type];
      const backgroundColor = blendWithWhite(typeColor, 0.15);
      const textColor = getAccessibleTextColor(backgroundColor, typeColor);
      const ratio = contrastRatio(textColor, backgroundColor);

      expect(
        ratio,
        `Unselected ${type} (bg: ${backgroundColor}, text: ${textColor}) ratio ${ratio.toFixed(2)}`,
      ).toBeGreaterThanOrEqual(WCAG_AA_MIN_CONTRAST);
    }
  });

  it('getAccessibleTextColor always returns a color meeting 4.5:1 against background', () => {
    // Property: for any type color used as background, the accessible text color meets contrast
    const typeArb = fc.constantFrom(...allTypes);

    fc.assert(
      fc.property(typeArb, (type) => {
        const typeColor = TYPE_COLORS[type];
        const accessibleText = getAccessibleTextColor(typeColor, '#FFFFFF');
        const ratio = contrastRatio(accessibleText, typeColor);

        expect(ratio).toBeGreaterThanOrEqual(WCAG_AA_MIN_CONTRAST);
      }),
      { numRuns: 100 },
    );
  });
});
