import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';

import type { BattleState, FieldConditions, OpponentPokemon } from '@/types/battle';

// Re-export types for convenience
export type { BattleState, OpponentPokemon, FieldConditions } from '@/types/battle';

export interface BattleStatePanelProps {
  battleState: BattleState;
}

// --- Sub-components ---

function HPBar({ percent }: { percent: number }) {
  const clampedPercent = Math.max(0, Math.min(100, percent));
  let barColor = '#22c55e'; // green
  if (clampedPercent <= 25)
    barColor = '#ef4444'; // red
  else if (clampedPercent <= 50) barColor = '#f59e0b'; // amber

  return (
    <View style={hpStyles.container}>
      <View style={[hpStyles.bar, { width: `${clampedPercent}%`, backgroundColor: barColor }]} />
    </View>
  );
}

const hpStyles = StyleSheet.create({
  container: {
    height: 6,
    backgroundColor: '#e5e7eb',
    borderRadius: 3,
    overflow: 'hidden',
    flex: 1,
  },
  bar: {
    height: '100%',
    borderRadius: 3,
  },
});

function WeatherLabel({ weather }: { weather: FieldConditions['weather'] }) {
  if (weather === 'none') return null;
  const labels: Record<string, string> = {
    sun: '☀️ Sun',
    rain: '🌧️ Rain',
    sand: '🏜️ Sand',
    snow: '❄️ Snow',
  };
  return (
    <View style={fieldStyles.chip}>
      <Text style={fieldStyles.chipText}>{labels[weather]}</Text>
    </View>
  );
}

function TerrainLabel({ terrain }: { terrain: FieldConditions['terrain'] }) {
  if (terrain === 'none') return null;
  const labels: Record<string, string> = {
    electric: '⚡ Electric Terrain',
    grassy: '🌿 Grassy Terrain',
    misty: '🌫️ Misty Terrain',
    psychic: '🔮 Psychic Terrain',
  };
  return (
    <View style={fieldStyles.chip}>
      <Text style={fieldStyles.chipText}>{labels[terrain]}</Text>
    </View>
  );
}

const fieldStyles = StyleSheet.create({
  chip: {
    backgroundColor: '#e0e7ff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  chipText: {
    fontSize: 12,
    color: '#3730a3',
    fontWeight: '500',
  },
});

// --- Main Component ---

/**
 * BattleStatePanel displays the current battle state as a sidebar:
 * - User's team with active indicator
 * - Opponent's revealed Pokémon with HP and known moves
 * - Field conditions (weather, terrain, hazards, screens, speed mods)
 */
export function BattleStatePanel({ battleState }: BattleStatePanelProps) {
  const { userTeam, opponentRevealed, fieldConditions, activeUserPokemon, activeOpponentPokemon } =
    battleState;

  const hasFieldEffects =
    fieldConditions.weather !== 'none' ||
    fieldConditions.terrain !== 'none' ||
    fieldConditions.hazards.userSide.length > 0 ||
    fieldConditions.hazards.opponentSide.length > 0 ||
    fieldConditions.screens.userSide.length > 0 ||
    fieldConditions.screens.opponentSide.length > 0 ||
    fieldConditions.speedModifiers.length > 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      accessibilityRole="summary"
      accessibilityLabel="Battle state panel"
    >
      {/* Your Team Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Your Team</Text>
        {userTeam.length === 0 ? (
          <Text style={styles.emptyText}>No team selected</Text>
        ) : (
          userTeam.map((pokemon, index) => (
            <View
              key={`user-${pokemon.pokemonId}-${index}`}
              style={[styles.pokemonRow, activeUserPokemon === index && styles.activePokemonRow]}
              accessibilityLabel={`${pokemon.name}${activeUserPokemon === index ? ' (active)' : ''}`}
            >
              <Text style={styles.pokemonName}>
                {activeUserPokemon === index ? '▶ ' : ''}
                {pokemon.name}
              </Text>
              <Text style={styles.pokemonMeta}>{pokemon.item || 'No item'}</Text>
            </View>
          ))
        )}
      </View>

      {/* Opponent Revealed Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Opponent ({opponentRevealed.length}/6 revealed)</Text>
        {opponentRevealed.length === 0 ? (
          <Text style={styles.emptyText}>No Pokémon revealed yet</Text>
        ) : (
          opponentRevealed.map((pokemon, index) => (
            <View
              key={`opp-${pokemon.name}-${index}`}
              style={[
                styles.opponentCard,
                activeOpponentPokemon === index && styles.activeOpponentCard,
              ]}
              accessibilityLabel={`Opponent ${pokemon.name}, ${pokemon.estimatedHpPercent}% HP${activeOpponentPokemon === index ? ' (active)' : ''}`}
            >
              <View style={styles.opponentHeader}>
                <Text style={styles.pokemonName}>
                  {activeOpponentPokemon === index ? '▶ ' : ''}
                  {pokemon.name}
                </Text>
                {pokemon.status ? (
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusText}>{pokemon.status}</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.hpRow}>
                <HPBar percent={pokemon.estimatedHpPercent} />
                <Text style={styles.hpText}>{pokemon.estimatedHpPercent}%</Text>
              </View>
              {pokemon.knownMoves.length > 0 && (
                <View style={styles.movesRow}>
                  {pokemon.knownMoves.map((move) => (
                    <Text key={move} style={styles.moveChip}>
                      {move}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          ))
        )}
      </View>

      {/* Field Conditions Section */}
      {hasFieldEffects ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Field Conditions</Text>

          <View style={styles.fieldRow}>
            <WeatherLabel weather={fieldConditions.weather} />
            <TerrainLabel terrain={fieldConditions.terrain} />
          </View>

          {fieldConditions.hazards.userSide.length > 0 && (
            <View style={styles.fieldSubSection}>
              <Text style={styles.fieldLabel}>Your hazards:</Text>
              <View style={styles.fieldRow}>
                {fieldConditions.hazards.userSide.map((h) => (
                  <View key={h} style={styles.hazardChip}>
                    <Text style={styles.hazardText}>{h}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {fieldConditions.hazards.opponentSide.length > 0 && (
            <View style={styles.fieldSubSection}>
              <Text style={styles.fieldLabel}>Opponent hazards:</Text>
              <View style={styles.fieldRow}>
                {fieldConditions.hazards.opponentSide.map((h) => (
                  <View key={h} style={styles.hazardChip}>
                    <Text style={styles.hazardText}>{h}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {fieldConditions.screens.userSide.length > 0 && (
            <View style={styles.fieldSubSection}>
              <Text style={styles.fieldLabel}>Your screens:</Text>
              <View style={styles.fieldRow}>
                {fieldConditions.screens.userSide.map((s) => (
                  <View key={s} style={styles.screenChip}>
                    <Text style={styles.screenText}>{s}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {fieldConditions.screens.opponentSide.length > 0 && (
            <View style={styles.fieldSubSection}>
              <Text style={styles.fieldLabel}>Opponent screens:</Text>
              <View style={styles.fieldRow}>
                {fieldConditions.screens.opponentSide.map((s) => (
                  <View key={s} style={styles.screenChip}>
                    <Text style={styles.screenText}>{s}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {fieldConditions.speedModifiers.length > 0 && (
            <View style={styles.fieldSubSection}>
              <Text style={styles.fieldLabel}>Speed effects:</Text>
              <View style={styles.fieldRow}>
                {fieldConditions.speedModifiers.map((m) => (
                  <View key={m} style={styles.speedChip}>
                    <Text style={styles.speedText}>{m}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
    borderLeftWidth: 1,
    borderLeftColor: '#e5e7eb',
  },
  content: {
    padding: 16,
    gap: 20,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 13,
    color: '#9ca3af',
    fontStyle: 'italic',
  },
  pokemonRow: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  activePokemonRow: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
  },
  pokemonName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  pokemonMeta: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  opponentCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  activeOpponentCard: {
    borderColor: '#f87171',
    backgroundColor: '#fef2f2',
  },
  opponentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusBadge: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#92400e',
  },
  hpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hpText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6b7280',
    minWidth: 32,
    textAlign: 'right',
  },
  movesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  moveChip: {
    fontSize: 11,
    color: '#4b5563',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fieldRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fieldSubSection: {
    gap: 4,
    marginTop: 4,
  },
  fieldLabel: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
  },
  hazardChip: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  hazardText: {
    fontSize: 11,
    color: '#92400e',
    fontWeight: '500',
  },
  screenChip: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  screenText: {
    fontSize: 11,
    color: '#1e40af',
    fontWeight: '500',
  },
  speedChip: {
    backgroundColor: '#ede9fe',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  speedText: {
    fontSize: 11,
    color: '#5b21b6',
    fontWeight: '500',
  },
});
