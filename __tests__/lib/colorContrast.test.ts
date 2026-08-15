import { describe, it, expect } from 'vitest';

import {
  hexToRgb,
  relativeLuminance,
  contrastRatio,
  getAccessibleTextColor,
} from '../../lib/colorContrast';

describe('hexToRgb', () => {
  it('parses a valid 6-digit hex color', () => {
    expect(hexToRgb('#FF0000')).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb('#00FF00')).toEqual({ r: 0, g: 255, b: 0 });
    expect(hexToRgb('#0000FF')).toEqual({ r: 0, g: 0, b: 255 });
    expect(hexToRgb('#FFFFFF')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('parses a valid 3-digit hex color', () => {
    expect(hexToRgb('#F00')).toEqual({ r: 255, g: 0, b: 0 });
    expect(hexToRgb('#0F0')).toEqual({ r: 0, g: 255, b: 0 });
    expect(hexToRgb('#00F')).toEqual({ r: 0, g: 0, b: 255 });
    expect(hexToRgb('#FFF')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#000')).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('returns {0,0,0} for malformed strings', () => {
    expect(hexToRgb('')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('not-a-color')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#GG0000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#12345')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#1234567')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('FF0000')).toEqual({ r: 255, g: 0, b: 0 }); // without # still works (strip logic)
  });

  it('returns {0,0,0} for non-string input', () => {
    expect(hexToRgb(null as unknown as string)).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb(undefined as unknown as string)).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb(123 as unknown as string)).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe('relativeLuminance', () => {
  it('returns 0 for black', () => {
    expect(relativeLuminance(0, 0, 0)).toBe(0);
  });

  it('returns 1 for white', () => {
    expect(relativeLuminance(255, 255, 255)).toBe(1);
  });

  it('returns expected luminance for pure red', () => {
    const lum = relativeLuminance(255, 0, 0);
    expect(lum).toBeCloseTo(0.2126, 4);
  });

  it('returns expected luminance for pure green', () => {
    const lum = relativeLuminance(0, 255, 0);
    expect(lum).toBeCloseTo(0.7152, 4);
  });

  it('returns expected luminance for pure blue', () => {
    const lum = relativeLuminance(0, 0, 255);
    expect(lum).toBeCloseTo(0.0722, 4);
  });
});

describe('contrastRatio', () => {
  it('returns 21:1 for white vs black', () => {
    const ratio = contrastRatio('#FFFFFF', '#000000');
    expect(ratio).toBeCloseTo(21, 0);
  });

  it('returns 1:1 for same colors (white vs white)', () => {
    const ratio = contrastRatio('#FFFFFF', '#FFFFFF');
    expect(ratio).toBeCloseTo(1, 1);
  });

  it('returns 1:1 for same colors (black vs black)', () => {
    const ratio = contrastRatio('#000000', '#000000');
    expect(ratio).toBeCloseTo(1, 1);
  });

  it('is symmetric (order of colors does not matter)', () => {
    const ratio1 = contrastRatio('#EE8130', '#FFFFFF');
    const ratio2 = contrastRatio('#FFFFFF', '#EE8130');
    expect(ratio1).toBeCloseTo(ratio2, 5);
  });

  it('returns expected ratio for known pair #EE8130 (Fire) vs #FFFFFF', () => {
    // Fire orange (#EE8130) has relative luminance ~0.346
    // White (#FFFFFF) has relative luminance 1.0
    // Contrast = (1 + 0.05) / (0.346 + 0.05) ≈ 2.65
    const ratio = contrastRatio('#EE8130', '#FFFFFF');
    expect(ratio).toBeGreaterThan(2);
    expect(ratio).toBeLessThan(3);
  });

  it('returns expected ratio for dark color vs white', () => {
    // Dark type color #705746
    const ratio = contrastRatio('#705746', '#FFFFFF');
    expect(ratio).toBeGreaterThan(4.5); // should meet WCAG AA
  });
});

describe('getAccessibleTextColor', () => {
  it('returns preferred text if it meets 4.5:1 contrast', () => {
    // White text on dark background (#705746 dark type) should meet contrast
    const result = getAccessibleTextColor('#705746', '#FFFFFF');
    expect(result).toBe('#FFFFFF');
  });

  it('falls back to white or black when preferred does not meet contrast', () => {
    // Yellow text (#F7D02C) on white background has very poor contrast
    const result = getAccessibleTextColor('#FFFFFF', '#F7D02C');
    // Should fall back to #000000 (black provides better contrast on white)
    expect(result).toBe('#000000');
  });

  it('returns #000000 for malformed background input', () => {
    const result = getAccessibleTextColor('not-a-color', '#FFFFFF');
    expect(result).toBe('#000000');
  });

  it('returns #FFFFFF when white provides better contrast than black', () => {
    // Dark background (e.g. Ghost type #735797)
    const result = getAccessibleTextColor('#735797', '#F7D02C');
    // Yellow on purple doesn't meet 4.5:1, and white provides better contrast on dark bg
    const whiteRatio = contrastRatio('#735797', '#FFFFFF');
    const blackRatio = contrastRatio('#735797', '#000000');
    if (whiteRatio >= blackRatio) {
      expect(result).toBe('#FFFFFF');
    } else {
      expect(result).toBe('#000000');
    }
  });

  it('returns preferred text when it already has sufficient contrast on dark bg', () => {
    // White text on black background is 21:1
    const result = getAccessibleTextColor('#000000', '#FFFFFF');
    expect(result).toBe('#FFFFFF');
  });

  it('returns #000000 when black text is preferred and meets contrast on white', () => {
    // Black text on white background is 21:1
    const result = getAccessibleTextColor('#FFFFFF', '#000000');
    expect(result).toBe('#000000');
  });
});
