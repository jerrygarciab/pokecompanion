import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

/** Pokémon type color palette */
const TYPE_COLORS: Record<string, string> = {
  normal: '#A8A77A',
  fire: '#EE8130',
  water: '#6390F0',
  electric: '#F7D02C',
  grass: '#7AC74C',
  ice: '#96D9D6',
  fighting: '#C22E28',
  poison: '#A33EA1',
  ground: '#E2BF65',
  flying: '#A98FF3',
  psychic: '#F95587',
  bug: '#A6B91A',
  rock: '#B6A136',
  ghost: '#735797',
  dragon: '#6F35FC',
  dark: '#705746',
  steel: '#B7B7CE',
  fairy: '#D685AD',
};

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
