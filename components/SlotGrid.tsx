import React from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';

// --- Types ---

export interface PokemonBuild {
  pokemonId: number;
  name: string;
  sprite: string;
  moves: string[];
  item: string;
  ability: string;
  evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  nature: string;
}

export interface TeamSlot {
  position: number; // 1-6
  pokemon: PokemonBuild | null;
}

export interface SlotGridProps {
  slots: TeamSlot[];
  onSlotTap: (position: number) => void;
  editable: boolean;
}

// --- Sub-components ---

function EmptySlot({
  position,
  onTap,
  editable,
}: {
  position: number;
  onTap: (position: number) => void;
  editable: boolean;
}) {
  return (
    <Pressable
      style={[styles.slot, styles.emptySlot]}
      onPress={() => editable && onTap(position)}
      disabled={!editable}
      accessibilityRole="button"
      accessibilityLabel={`Empty slot ${position}. Tap to add a Pokémon`}
      accessibilityState={{ disabled: !editable }}
    >
      <Text style={styles.plusIcon}>+</Text>
      <Text style={styles.slotLabel}>Slot {position}</Text>
    </Pressable>
  );
}

function FilledSlot({
  slot,
  onTap,
  editable,
}: {
  slot: TeamSlot;
  onTap: (position: number) => void;
  editable: boolean;
}) {
  const pokemon = slot.pokemon!;
  return (
    <Pressable
      style={[styles.slot, styles.filledSlot]}
      onPress={() => onTap(slot.position)}
      accessibilityRole="button"
      accessibilityLabel={`Slot ${slot.position}: ${pokemon.name}. ${editable ? 'Tap to edit' : 'Tap to view details'}`}
    >
      <Image
        source={{ uri: pokemon.sprite }}
        style={styles.sprite}
        accessibilityLabel={`${pokemon.name} sprite`}
      />
      <Text style={styles.pokemonName} numberOfLines={1}>
        {pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1)}
      </Text>
    </Pressable>
  );
}

// --- Main Component ---

/**
 * SlotGrid renders a 2x3 grid of team slots. Each slot is either empty (showing a "+" icon)
 * or filled (showing the Pokémon sprite and name). Tapping a slot triggers onSlotTap
 * which the parent handles (opening search for empty, edit sheet for filled).
 */
export function SlotGrid({ slots, onSlotTap, editable }: SlotGridProps) {
  // Ensure we always have exactly 6 slots, sorted by position
  const normalizedSlots: TeamSlot[] = Array.from({ length: 6 }, (_, i) => {
    const existing = slots.find((s) => s.position === i + 1);
    return existing ?? { position: i + 1, pokemon: null };
  });

  return (
    <View style={styles.grid} accessibilityLabel="Team slots">
      {normalizedSlots.map((slot) =>
        slot.pokemon ? (
          <FilledSlot key={slot.position} slot={slot} onTap={onSlotTap} editable={editable} />
        ) : (
          <EmptySlot
            key={slot.position}
            position={slot.position}
            onTap={onSlotTap}
            editable={editable}
          />
        ),
      )}
    </View>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  slot: {
    width: '30%',
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  emptySlot: {
    backgroundColor: '#f3f4f6',
    borderWidth: 2,
    borderColor: '#d1d5db',
    borderStyle: 'dashed',
  },
  filledSlot: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  plusIcon: {
    fontSize: 28,
    color: '#9ca3af',
    fontWeight: '300',
  },
  slotLabel: {
    fontSize: 10,
    color: '#9ca3af',
    marginTop: 2,
  },
  sprite: {
    width: 48,
    height: 48,
    resizeMode: 'contain',
  },
  pokemonName: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1e3a5f',
    marginTop: 2,
    textAlign: 'center',
  },
});
