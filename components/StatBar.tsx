import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

/** Stat name abbreviations for compact display */
const STAT_LABELS: Record<string, string> = {
  hp: 'HP',
  attack: 'Atk',
  defense: 'Def',
  'special-attack': 'SpA',
  'special-defense': 'SpD',
  speed: 'Spe',
};

/** Color thresholds for stat value visualization */
function getStatColor(value: number): string {
  if (value >= 150) return '#00C853';
  if (value >= 120) return '#64DD17';
  if (value >= 90) return '#AEEA00';
  if (value >= 60) return '#FFD600';
  if (value >= 30) return '#FF9100';
  return '#FF3D00';
}

interface StatBarProps {
  /** Raw stat name from the API (e.g. "hp", "attack", "special-attack") */
  name: string;
  /** Base stat value (0-255) */
  value: number;
  /** Maximum value for the bar scale (default 255) */
  maxValue?: number;
}

/**
 * Horizontal bar showing a base stat value on a 0-255 scale.
 * Displays the abbreviated stat name, numeric value, and a filled bar.
 */
export function StatBar({ name, value, maxValue = 255 }: StatBarProps) {
  const label = STAT_LABELS[name] ?? name;
  const percentage = Math.min((value / maxValue) * 100, 100);
  const color = getStatColor(value);

  return (
    <View style={styles.container} accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
      <View style={styles.barBackground}>
        <View style={[styles.barFill, { width: `${percentage}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 3,
  },
  label: {
    width: 36,
    fontSize: 12,
    fontWeight: '600',
    color: '#555',
  },
  value: {
    width: 32,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'right',
    marginRight: 8,
    color: '#333',
  },
  barBackground: {
    flex: 1,
    height: 8,
    backgroundColor: '#E0E0E0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
});
