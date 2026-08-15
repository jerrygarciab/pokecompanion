import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';

import { useBreakpoint } from '../hooks/useBreakpoint';
import { TYPE_COLORS } from '../lib/typeColors';
import { FilterRow } from './FilterRow';
import { TypeChip } from './TypeChip';
import { AbilitySearchInput } from './AbilitySearchInput';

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

const POKEMON_TYPES: FilterOption[] = Object.keys(TYPE_COLORS).map((t) => ({
  label: t.charAt(0).toUpperCase() + t.slice(1),
  value: t,
  category: 'type',
}));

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
 * Pure function for filter toggle state transitions.
 * Exported for property-based testing (tasks 8.2, 8.3).
 *
 * - If current filter for category === value → set to null (deselect)
 * - If current filter for category !== value → set to value (select/swap)
 */
export function handleFilterPress(
  category: 'type' | 'generation' | 'ability',
  value: string,
  currentFilters: ActiveFilters,
): ActiveFilters {
  const currentValue = currentFilters[category];
  const newValue = currentValue === value ? null : value;
  return { ...currentFilters, [category]: newValue };
}

/**
 * Multi-row responsive filter layout with three independently scrollable rows:
 * Type (colored chips), Generation (standard chips), and Ability (common chips + search).
 *
 * Maintains the existing ActiveFilters interface and onFilterChange callback contract.
 */
export function FilterChips({ activeFilters, onFilterChange }: FilterChipsProps) {
  const { isDesktop } = useBreakpoint();

  const handlePress = (option: FilterOption) => {
    onFilterChange(handleFilterPress(option.category, option.value, activeFilters));
  };

  const handleAbilitySelect = (ability: string) => {
    onFilterChange(handleFilterPress('ability', ability, activeFilters));
  };

  return (
    <View style={[styles.container, isDesktop && styles.containerDesktop]}>
      {/* Type row */}
      <FilterRow
        label="Type"
        isDesktop={isDesktop}
        accessibilityLabel="Filter by Pokémon type"
      >
        {POKEMON_TYPES.map((option) => (
          <TypeChip
            key={option.value}
            type={option.value}
            label={option.label}
            isActive={activeFilters.type === option.value}
            onPress={() => handlePress(option)}
          />
        ))}
      </FilterRow>

      {/* Generation row */}
      <FilterRow
        label="Gen"
        isDesktop={isDesktop}
        accessibilityLabel="Filter by generation"
      >
        {GENERATIONS.map((option) => {
          const isActive = activeFilters.generation === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => handlePress(option)}
              style={[styles.chip, isActive && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Filter by generation: ${option.label}`}
            >
              <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </FilterRow>

      {/* Ability row */}
      <FilterRow
        label="Ability"
        isDesktop={isDesktop}
        accessibilityLabel="Filter by ability"
      >
        {COMMON_ABILITIES.map((option) => {
          const isActive = activeFilters.ability === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => handlePress(option)}
              style={[styles.chip, isActive && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Filter by ability: ${option.label}`}
            >
              <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
        <AbilitySearchInput onSelectAbility={handleAbilitySelect} />
      </FilterRow>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
  },
  containerDesktop: {
    maxHeight: 300,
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
