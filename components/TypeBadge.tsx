import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

import { TYPE_COLORS } from '../lib/typeColors';

interface TypeBadgeProps {
  type: string;
  size?: 'small' | 'medium';
}

/**
 * Colored badge displaying a Pokémon type name.
 */
export function TypeBadge({ type, size = 'small' }: TypeBadgeProps) {
  const backgroundColor = TYPE_COLORS[type.toLowerCase()] ?? '#777';
  const isSmall = size === 'small';

  return (
    <View
      style={[styles.badge, { backgroundColor }, isSmall ? styles.badgeSmall : styles.badgeMedium]}
      accessibilityRole="text"
      accessibilityLabel={`Type: ${type}`}
    >
      <Text style={[styles.text, isSmall ? styles.textSmall : styles.textMedium]}>
        {type.charAt(0).toUpperCase() + type.slice(1)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  badgeSmall: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeMedium: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  text: {
    color: '#fff',
    fontWeight: '600',
  },
  textSmall: {
    fontSize: 10,
  },
  textMedium: {
    fontSize: 12,
  },
});
