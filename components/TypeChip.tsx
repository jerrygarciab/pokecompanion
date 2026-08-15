import React from 'react';
import { Pressable, Text, StyleSheet } from 'react-native';
import { TYPE_COLORS } from '../lib/typeColors';
import { getAccessibleTextColor } from '../lib/colorContrast';

export interface TypeChipProps {
  /** The Pokémon type key (e.g. "fire") */
  type: string;
  /** Display label (e.g. "Fire") */
  label: string;
  /** Whether this chip is currently selected */
  isActive: boolean;
  /** Called when the chip is pressed */
  onPress: () => void;
}

/**
 * A filter chip representing a Pokémon type with a type-colored background.
 *
 * Unselected: 15% opacity type color background, full type color text.
 * Active: full type color background, white text (contrast-adjusted).
 */
export function TypeChip({ type, label, isActive, onPress }: TypeChipProps) {
  const typeColor = TYPE_COLORS[type.toLowerCase()] ?? '#777777';

  // Background: active uses full color, unselected uses 15% opacity (hex alpha '26' ≈ 15%)
  const backgroundColor = isActive ? typeColor : `${typeColor}26`;

  // For unselected state, the effective rendered background against white is a light tint.
  // We compute the effective background color to evaluate contrast properly.
  // 15% opacity hex color on white (#FFFFFF) blends to an effective RGB value.
  const effectiveBackground = isActive ? typeColor : blendWithWhite(typeColor, 0.15);

  // Text color: preferred is full type color (unselected) or white (active), adjusted for contrast.
  const textColor = isActive
    ? getAccessibleTextColor(typeColor, '#FFFFFF')
    : getAccessibleTextColor(effectiveBackground, typeColor);

  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, { backgroundColor }]}
      accessibilityRole="button"
      accessibilityLabel={`Filter by type: ${label}`}
      accessibilityState={{ selected: isActive }}
    >
      <Text style={[styles.chipText, { color: textColor }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * Blends a hex color with white at a given opacity.
 * Returns the effective color as a hex string.
 */
function blendWithWhite(hex: string, opacity: number): string {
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
    return '#FFFFFF';
  }

  // Blend with white: result = fg * opacity + bg * (1 - opacity)
  const blendedR = Math.round(r * opacity + 255 * (1 - opacity));
  const blendedG = Math.round(g * opacity + 255 * (1 - opacity));
  const blendedB = Math.round(b * opacity + 255 * (1 - opacity));

  const toHex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toHex(blendedR)}${toHex(blendedG)}${toHex(blendedB)}`;
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
