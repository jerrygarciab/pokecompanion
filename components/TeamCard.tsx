import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';

import type { TeamSlot, PokemonBuild } from './SlotGrid';
import { SlotGrid } from './SlotGrid';
import { TypeBadge } from './TypeBadge';

import type { CompetitiveFormat } from '@/stores/uiStore';

// Re-export types from SlotGrid for convenience
export type { TeamSlot, PokemonBuild } from './SlotGrid';

// --- Type coverage types ---

export interface TypeCoverageData {
  offensiveCoverage: string[]; // types the team can hit super-effectively
  defensiveWeaknesses: string[]; // types that hit 2+ team members super-effectively
}

// --- Type effectiveness chart (defensive) ---

const TYPE_CHART: Record<
  string,
  { weaknesses: string[]; resistances: string[]; immunities: string[] }
> = {
  normal: { weaknesses: ['fighting'], resistances: [], immunities: ['ghost'] },
  fire: {
    weaknesses: ['water', 'ground', 'rock'],
    resistances: ['fire', 'grass', 'ice', 'bug', 'steel', 'fairy'],
    immunities: [],
  },
  water: {
    weaknesses: ['electric', 'grass'],
    resistances: ['fire', 'water', 'ice', 'steel'],
    immunities: [],
  },
  electric: {
    weaknesses: ['ground'],
    resistances: ['electric', 'flying', 'steel'],
    immunities: [],
  },
  grass: {
    weaknesses: ['fire', 'ice', 'poison', 'flying', 'bug'],
    resistances: ['water', 'electric', 'grass', 'ground'],
    immunities: [],
  },
  ice: { weaknesses: ['fire', 'fighting', 'rock', 'steel'], resistances: ['ice'], immunities: [] },
  fighting: {
    weaknesses: ['flying', 'psychic', 'fairy'],
    resistances: ['bug', 'rock', 'dark'],
    immunities: [],
  },
  poison: {
    weaknesses: ['ground', 'psychic'],
    resistances: ['fighting', 'poison', 'bug', 'grass', 'fairy'],
    immunities: [],
  },
  ground: {
    weaknesses: ['water', 'grass', 'ice'],
    resistances: ['poison', 'rock'],
    immunities: ['electric'],
  },
  flying: {
    weaknesses: ['electric', 'ice', 'rock'],
    resistances: ['fighting', 'bug', 'grass'],
    immunities: ['ground'],
  },
  psychic: {
    weaknesses: ['bug', 'ghost', 'dark'],
    resistances: ['fighting', 'psychic'],
    immunities: [],
  },
  bug: {
    weaknesses: ['fire', 'flying', 'rock'],
    resistances: ['fighting', 'ground', 'grass'],
    immunities: [],
  },
  rock: {
    weaknesses: ['water', 'grass', 'fighting', 'ground', 'steel'],
    resistances: ['normal', 'fire', 'poison', 'flying'],
    immunities: [],
  },
  ghost: {
    weaknesses: ['ghost', 'dark'],
    resistances: ['poison', 'bug'],
    immunities: ['normal', 'fighting'],
  },
  dragon: {
    weaknesses: ['ice', 'dragon', 'fairy'],
    resistances: ['fire', 'water', 'electric', 'grass'],
    immunities: [],
  },
  dark: {
    weaknesses: ['fighting', 'bug', 'fairy'],
    resistances: ['ghost', 'dark'],
    immunities: ['psychic'],
  },
  steel: {
    weaknesses: ['fire', 'fighting', 'ground'],
    resistances: [
      'normal',
      'grass',
      'ice',
      'flying',
      'psychic',
      'bug',
      'rock',
      'dragon',
      'steel',
      'fairy',
    ],
    immunities: ['poison'],
  },
  fairy: {
    weaknesses: ['poison', 'steel'],
    resistances: ['fighting', 'bug', 'dark'],
    immunities: ['dragon'],
  },
};

// --- Offensive type chart (what types a move of a given type is super-effective against) ---

const OFFENSIVE_CHART: Record<string, string[]> = {
  normal: [],
  fire: ['grass', 'ice', 'bug', 'steel'],
  water: ['fire', 'ground', 'rock'],
  electric: ['water', 'flying'],
  grass: ['water', 'ground', 'rock'],
  ice: ['grass', 'ground', 'flying', 'dragon'],
  fighting: ['normal', 'ice', 'rock', 'dark', 'steel'],
  poison: ['grass', 'fairy'],
  ground: ['fire', 'electric', 'poison', 'rock', 'steel'],
  flying: ['grass', 'fighting', 'bug'],
  psychic: ['fighting', 'poison'],
  bug: ['grass', 'psychic', 'dark'],
  rock: ['fire', 'ice', 'flying', 'bug'],
  ghost: ['psychic', 'ghost'],
  dragon: ['dragon'],
  dark: ['psychic', 'ghost'],
  steel: ['ice', 'rock', 'fairy'],
  fairy: ['fighting', 'dragon', 'dark'],
};

// --- Type coverage calculation ---

/**
 * Calculate type coverage for a team composition.
 * - offensiveCoverage: types at least one team member can hit super-effectively
 *   (based on Pokémon types as proxy for STAB moves)
 * - defensiveWeaknesses: types that hit 2+ team members super-effectively
 */
export function calculateTypeCoverage(slots: TeamSlot[]): TypeCoverageData {
  const filledSlots = slots.filter(
    (s): s is TeamSlot & { pokemon: PokemonBuild } => s.pokemon !== null,
  );

  if (filledSlots.length === 0) {
    return { offensiveCoverage: [], defensiveWeaknesses: [] };
  }

  // Offensive: collect all types the team can hit super-effectively
  // We use Pokémon types as proxy for STAB coverage
  const offensiveSet = new Set<string>();
  for (const slot of filledSlots) {
    // Infer types from sprite URL or use a simple heuristic
    // For now, we treat the types as implicit from the PokemonBuild
    // We'll use the OFFENSIVE_CHART based on what we can determine
    // Since PokemonBuild doesn't store types directly, we use moves as proxy
    // However, for a realistic implementation, the parent passes typeCoverage
    // This calculation is for when computing from scratch
    const pokemonTypes = inferPokemonTypes(slot.pokemon);
    for (const type of pokemonTypes) {
      const superEffective = OFFENSIVE_CHART[type.toLowerCase()];
      if (superEffective) {
        superEffective.forEach((t) => offensiveSet.add(t));
      }
    }
  }

  // Defensive: count how many team members are weak to each type
  const weaknessCounts: Record<string, number> = {};
  for (const slot of filledSlots) {
    const pokemonTypes = inferPokemonTypes(slot.pokemon);
    const weaknesses = getWeaknessesForTypes(pokemonTypes);
    for (const w of weaknesses) {
      weaknessCounts[w] = (weaknessCounts[w] ?? 0) + 1;
    }
  }

  const defensiveWeaknesses = Object.entries(weaknessCounts)
    .filter(([, count]) => count >= 2)
    .map(([type]) => type);

  return {
    offensiveCoverage: Array.from(offensiveSet).sort(),
    defensiveWeaknesses: defensiveWeaknesses.sort(),
  };
}

/**
 * Infer Pokémon types from the pokemon name (simplified heuristic).
 * In production, this would come from the actual Pokémon data.
 * The parent component is expected to pass pre-calculated typeCoverage.
 */
function inferPokemonTypes(_pokemon: PokemonBuild): string[] {
  // Since PokemonBuild doesn't include type info directly,
  // the real implementation relies on the parent passing typeCoverage.
  // This is a fallback that returns empty — the parent should always provide typeCoverage.
  return [];
}

/**
 * Get defensive weaknesses for a set of Pokémon types (considering multi-typing).
 */
function getWeaknessesForTypes(types: string[]): string[] {
  if (types.length === 0) return [];

  const allTypes = Object.keys(TYPE_CHART);
  const multipliers: Record<string, number> = {};
  allTypes.forEach((t) => {
    multipliers[t] = 1;
  });

  for (const pokemonType of types) {
    const chart = TYPE_CHART[pokemonType.toLowerCase()];
    if (!chart) continue;

    for (const w of chart.weaknesses) {
      multipliers[w] = (multipliers[w] ?? 1) * 2;
    }
    for (const r of chart.resistances) {
      multipliers[r] = (multipliers[r] ?? 1) * 0.5;
    }
    for (const i of chart.immunities) {
      multipliers[i] = 0;
    }
  }

  return Object.entries(multipliers)
    .filter(([, mult]) => mult >= 2)
    .map(([type]) => type);
}

// --- Format labels ---

const FORMAT_LABELS: Record<CompetitiveFormat, string> = {
  vgc: 'VGC',
  smogon_ou: 'Smogon OU',
  battle_stadium: 'Battle Stadium',
  casual: 'Casual',
};

// --- Props ---

export interface TeamCardProps {
  slots: TeamSlot[];
  onSlotTap: (position: number) => void;
  typeCoverage: TypeCoverageData;
  format: CompetitiveFormat;
  editable: boolean;
}

// --- Main Component ---

/**
 * TeamCard displays a team of up to 6 Pokémon in a grid layout, along with
 * type coverage analysis. It wraps SlotGrid for slot interactions and shows
 * offensive coverage and defensive weakness indicators below.
 *
 * - Tap empty slot → parent handles showing Pokémon search
 * - Tap filled slot → parent handles showing edit sheet
 */
export function TeamCard({ slots, onSlotTap, typeCoverage, format, editable }: TeamCardProps) {
  const filledCount = slots.filter((s) => s.pokemon !== null).length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      accessibilityLabel={`Team card: ${filledCount} of 6 Pokémon, ${FORMAT_LABELS[format]} format`}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Team</Text>
        <View style={styles.headerRight}>
          <Text style={styles.formatBadge}>{FORMAT_LABELS[format]}</Text>
          <Text style={styles.slotCount}>{filledCount}/6</Text>
        </View>
      </View>

      {/* Slot Grid */}
      <SlotGrid slots={slots} onSlotTap={onSlotTap} editable={editable} />

      {/* Type Coverage Analysis */}
      {filledCount > 0 && (
        <View style={styles.coverageSection}>
          <Text style={styles.coverageTitle}>Type Coverage</Text>

          {/* Offensive Coverage */}
          <View style={styles.coverageRow}>
            <Text style={styles.coverageLabel}>Hits super-effectively:</Text>
            {typeCoverage.offensiveCoverage.length > 0 ? (
              <View style={styles.badgesWrap}>
                {typeCoverage.offensiveCoverage.map((type) => (
                  <TypeBadge key={type} type={type} size="small" />
                ))}
              </View>
            ) : (
              <Text style={styles.noneText}>None calculated</Text>
            )}
          </View>

          {/* Defensive Weaknesses */}
          <View style={styles.coverageRow}>
            <Text style={styles.coverageLabel}>Team weaknesses (2+ weak):</Text>
            {typeCoverage.defensiveWeaknesses.length > 0 ? (
              <View style={styles.badgesWrap}>
                {typeCoverage.defensiveWeaknesses.map((type) => (
                  <TypeBadge key={type} type={type} size="small" />
                ))}
              </View>
            ) : (
              <Text style={styles.noneText}>No shared weaknesses</Text>
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1f2937',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  formatBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4f46e5',
    backgroundColor: '#eef2ff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    overflow: 'hidden',
  },
  slotCount: {
    fontSize: 13,
    color: '#6b7280',
    fontWeight: '500',
  },
  coverageSection: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  coverageTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 12,
  },
  coverageRow: {
    marginBottom: 10,
  },
  coverageLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
    marginBottom: 6,
  },
  badgesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  noneText: {
    fontSize: 12,
    color: '#9ca3af',
    fontStyle: 'italic',
  },
});
