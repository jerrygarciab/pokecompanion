/**
 * WCAG 2.1 color contrast utilities.
 * Pure functions for computing relative luminance, contrast ratios,
 * and accessible text colors.
 */

/**
 * Parses a hex color string into its RGB components.
 * Supports 3-digit (#RGB) and 6-digit (#RRGGBB) formats.
 * Returns { r: 0, g: 0, b: 0 } for malformed input.
 */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  if (typeof hex !== 'string') {
    return { r: 0, g: 0, b: 0 };
  }

  const cleaned = hex.replace(/^#/, '');

  let r: number, g: number, b: number;

  if (cleaned.length === 3) {
    r = parseInt(cleaned[0] + cleaned[0], 16);
    g = parseInt(cleaned[1] + cleaned[1], 16);
    b = parseInt(cleaned[2] + cleaned[2], 16);
  } else if (cleaned.length === 6) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
  } else {
    return { r: 0, g: 0, b: 0 };
  }

  if (isNaN(r) || isNaN(g) || isNaN(b)) {
    return { r: 0, g: 0, b: 0 };
  }

  return { r, g, b };
}

/**
 * Computes the WCAG 2.1 relative luminance for an sRGB color.
 * Formula: L = 0.2126 * R + 0.7152 * G + 0.0722 * B
 * where each channel is linearized from the 0-255 sRGB value.
 */
export function relativeLuminance(r: number, g: number, b: number): number {
  const linearize = (channel: number): number => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/**
 * Computes the WCAG 2.1 contrast ratio between two hex colors.
 * Returns a value between 1 (identical) and 21 (black on white).
 * Formula: (L1 + 0.05) / (L2 + 0.05) where L1 >= L2.
 */
export function contrastRatio(color1: string, color2: string): number {
  const rgb1 = hexToRgb(color1);
  const rgb2 = hexToRgb(color2);

  const lum1 = relativeLuminance(rgb1.r, rgb1.g, rgb1.b);
  const lum2 = relativeLuminance(rgb2.r, rgb2.g, rgb2.b);

  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Returns an accessible text color for a given background.
 * If the preferredText color meets the 4.5:1 WCAG AA minimum contrast
 * against the background, it is returned as-is. Otherwise, returns
 * either #FFFFFF or #000000, whichever provides better contrast.
 *
 * Falls back to #000000 for malformed input.
 */
export function getAccessibleTextColor(background: string, preferredText: string): string {
  // If background is malformed, return safe fallback
  if (!isValidHex(background)) {
    return '#000000';
  }

  const ratio = contrastRatio(background, preferredText);

  if (ratio >= 4.5) {
    return preferredText;
  }

  // Preferred text doesn't meet contrast. Choose white or black.
  const whiteRatio = contrastRatio(background, '#FFFFFF');
  const blackRatio = contrastRatio(background, '#000000');

  return whiteRatio >= blackRatio ? '#FFFFFF' : '#000000';
}

/**
 * Checks whether a string is a valid hex color format.
 */
function isValidHex(hex: string): boolean {
  if (typeof hex !== 'string') {
    return false;
  }
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex);
}
