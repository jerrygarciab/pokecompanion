import React from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';

export interface FilterOption {
  label: string;
  value: string;
  category: 'type' | 'generation' | 'ability';
}

export interface ActiveFilters {
  type: string | null;
  generation: string | null;
  ability: string | null;
}

interface FilterChipsProps {
  /** Currently active filters */
  activeFilters: ActiveFilters;
  /** Called when a filter chip is toggled */
  onFilterChange: (filters: ActiveFilters) => void;
}

const POKEMON_TYPES: FilterOption[] = [
  'normal',
  'fire',
  'water',
  'electric',
  'grass',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
].map((t) => ({ label: t.charAt(0).toUpperCase() + t.slice(1), value: t, category: 'type' }));

const GENERATIONS: FilterOption[] = Array.from({ length: 9 }, (_, i) => ({
  label: `Gen ${i + 1}`,
  value: String(i + 1),
  category: 'generation',
}));

const COMMON_ABILITIES: FilterOption[] = [
  'intimidate',
  'levitate',
  'sturdy',
  'drizzle',
  'drought',
  'sand-stream',
  'snow-warning',
  'protean',
  'adaptability',
].map((a) => ({
  label: a
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' '),
  value: a,
  category: 'ability',
}));

/**
 * Horizontal scrolling filter chips for type, generation, and ability.
 * Tapping an active chip deselects it (toggles off).
 */
export function FilterChips({ activeFilters, onFilterChange }: FilterChipsProps) {
  const handlePress = (option: FilterOption) => {
    const currentValue = activeFilters[option.category];
    const newValue = currentValue === option.value ? null : option.value;
    onFilterChange({ ...activeFilters, [option.category]: newValue });
  };

  const renderChip = (option: FilterOption) => {
    const isActive = activeFilters[option.category] === option.value;
    return (
      <Pressable
        key={`${option.category}-${option.value}`}
        onPress={() => handlePress(option)}
        style={[styles.chip, isActive && styles.chipActive]}
        accessibilityRole="button"
        accessibilityState={{ selected: isActive }}
        accessibilityLabel={`Filter by ${option.category}: ${option.label}`}
      >
        <Text style={[styles.chipText, isActive && styles.chipTextActive]}>{option.label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        accessibilityRole="toolbar"
        accessibilityLabel="Pokémon filters"
      >
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Type</Text>
          {POKEMON_TYPES.map(renderChip)}
        </View>
        <View style={styles.divider} />
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Gen</Text>
          {GENERATIONS.map(renderChip)}
        </View>
        <View style={styles.divider} />
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Ability</Text>
          {COMMON_ABILITIES.map(renderChip)}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
  },
  scrollContent: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666',
    marginRight: 2,
  },
  divider: {
    width: 1,
    height: 20,
    backgroundColor: '#ddd',
    marginHorizontal: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  chipActive: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  chipText: {
    fontSize: 12,
    color: '#444',
    fontWeight: '500',
  },
  chipTextActive: {
    color: '#fff',
  },
});
