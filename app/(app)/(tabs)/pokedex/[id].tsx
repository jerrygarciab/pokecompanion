import { API_BASE } from '../../../../lib/apiConfig';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View, Text, ScrollView, Image, StyleSheet, ActivityIndicator } from 'react-native';

import { StatBar } from '../../../../components/StatBar';
import { TypeBadge } from '../../../../components/TypeBadge';

// --- Types matching API response from api/_lib/pokeapi.ts ---

interface PokemonStat {
  name: string;
  baseStat: number;
}

interface PokemonMove {
  name: string;
  learnMethod: string;
  levelLearnedAt: number;
}

interface PokemonAbility {
  name: string;
  isHidden: boolean;
}

interface PokemonType {
  name: string;
  slot: number;
}

interface PokemonData {
  id: number;
  name: string;
  sprite: string;
  types: PokemonType[];
  stats: PokemonStat[];
  moves: PokemonMove[];
  abilities: PokemonAbility[];
  height: number;
  weight: number;
}

interface EvolutionStage {
  id: number;
  name: string;
  trigger: string | null;
  minLevel: number | null;
}

// --- Type effectiveness lookup ---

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

function getTypeEffectiveness(types: PokemonType[]) {
  const multipliers: Record<string, number> = {};

  const allTypes = Object.keys(TYPE_CHART);
  allTypes.forEach((t) => {
    multipliers[t] = 1;
  });

  for (const pokemonType of types) {
    const chart = TYPE_CHART[pokemonType.name];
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

  const weaknesses: string[] = [];
  const resistances: string[] = [];
  const immunities: string[] = [];

  for (const [type, mult] of Object.entries(multipliers)) {
    if (mult === 0) immunities.push(type);
    else if (mult >= 2) weaknesses.push(type);
    else if (mult < 1) resistances.push(type);
  }

  return { weaknesses, resistances, immunities };
}

// --- Fetch functions ---

async function fetchPokemonDetail(id: string): Promise<PokemonData> {
  const response = await fetch(`${API_BASE}/api/pokemon/${id}`);
  if (!response.ok) throw new Error('Failed to fetch Pokémon detail');
  return response.json();
}

async function fetchEvolutionChain(id: string): Promise<EvolutionStage[]> {
  // Evolution data comes via a separate request since our API builds it from species + chain endpoints
  const response = await fetch(`${API_BASE}/api/pokemon/${id}`);
  if (!response.ok) return [];
  // Evolution chain could be a separate endpoint, but for now we fetch species data
  // We'll use a dedicated fetch — the API layer caches this
  try {
    const speciesRes = await fetch(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
    if (!speciesRes.ok) return [];
    const species = await speciesRes.json();
    const chainRes = await fetch(species.evolution_chain.url);
    if (!chainRes.ok) return [];
    const chain = await chainRes.json();
    return flattenChain(chain.chain);
  } catch {
    return [];
  }
}

function flattenChain(link: {
  species: { name: string; url: string };
  evolution_details: Array<{ trigger: { name: string }; min_level: number | null }>;
  evolves_to: Array<typeof link>;
}): EvolutionStage[] {
  const stages: EvolutionStage[] = [];
  const traverse = (node: typeof link) => {
    const detail = node.evolution_details[0];
    const parts = node.species.url.replace(/\/$/, '').split('/');
    const id = parseInt(parts[parts.length - 1], 10);
    stages.push({
      id,
      name: node.species.name,
      trigger: detail?.trigger?.name ?? null,
      minLevel: detail?.min_level ?? null,
    });
    for (const child of node.evolves_to) {
      traverse(child);
    }
  };
  traverse(link);
  return stages;
}

// --- Screen Component ---

export default function PokemonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const {
    data: pokemon,
    isLoading,
    error,
  } = useQuery<PokemonData>({
    queryKey: ['pokemon', id],
    queryFn: () => fetchPokemonDetail(id),
    enabled: !!id,
  });

  const { data: evolutionChain } = useQuery<EvolutionStage[]>({
    queryKey: ['evolution', id],
    queryFn: () => fetchEvolutionChain(id),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#EE8130" />
        <Text style={styles.loadingText}>Loading Pokémon...</Text>
      </View>
    );
  }

  if (error || !pokemon) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Failed to load Pokémon data.</Text>
      </View>
    );
  }

  const { weaknesses, resistances, immunities } = getTypeEffectiveness(pokemon.types);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header: Name, Sprite, Types */}
      <View style={styles.header}>
        <Image
          source={{ uri: pokemon.sprite }}
          style={styles.sprite}
          accessibilityLabel={`${pokemon.name} sprite`}
        />
        <Text style={styles.name}>
          {pokemon.name.charAt(0).toUpperCase() + pokemon.name.slice(1)}
        </Text>
        <Text style={styles.dexNumber}>#{String(pokemon.id).padStart(3, '0')}</Text>
        <View style={styles.typesRow}>
          {pokemon.types.map((t) => (
            <TypeBadge key={t.name} type={t.name} size="medium" />
          ))}
        </View>
      </View>

      {/* Base Stats */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Base Stats</Text>
        {pokemon.stats.map((stat) => (
          <StatBar key={stat.name} name={stat.name} value={stat.baseStat} />
        ))}
        <Text style={styles.totalStat}>
          Total: {pokemon.stats.reduce((sum, s) => sum + s.baseStat, 0)}
        </Text>
      </View>

      {/* Type Effectiveness */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Type Effectiveness</Text>
        {weaknesses.length > 0 && (
          <View style={styles.typeRow}>
            <Text style={styles.typeLabel}>Weak to:</Text>
            <View style={styles.badgesWrap}>
              {weaknesses.map((t) => (
                <TypeBadge key={t} type={t} size="small" />
              ))}
            </View>
          </View>
        )}
        {resistances.length > 0 && (
          <View style={styles.typeRow}>
            <Text style={styles.typeLabel}>Resists:</Text>
            <View style={styles.badgesWrap}>
              {resistances.map((t) => (
                <TypeBadge key={t} type={t} size="small" />
              ))}
            </View>
          </View>
        )}
        {immunities.length > 0 && (
          <View style={styles.typeRow}>
            <Text style={styles.typeLabel}>Immune to:</Text>
            <View style={styles.badgesWrap}>
              {immunities.map((t) => (
                <TypeBadge key={t} type={t} size="small" />
              ))}
            </View>
          </View>
        )}
      </View>

      {/* Evolution Chain */}
      {evolutionChain && evolutionChain.length > 1 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Evolution Chain</Text>
          <View style={styles.evolutionRow}>
            {evolutionChain.map((stage, index) => (
              <React.Fragment key={stage.id}>
                {index > 0 && (
                  <View style={styles.evolutionArrow}>
                    <Text style={styles.arrowText}>→</Text>
                    {stage.minLevel ? (
                      <Text style={styles.levelText}>Lv. {stage.minLevel}</Text>
                    ) : null}
                    {stage.trigger && stage.trigger !== 'level-up' ? (
                      <Text style={styles.levelText}>{stage.trigger}</Text>
                    ) : null}
                  </View>
                )}
                <View style={styles.evolutionStage}>
                  <Image
                    source={{
                      uri: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${stage.id}.png`,
                    }}
                    style={styles.evolutionSprite}
                    accessibilityLabel={`${stage.name} sprite`}
                  />
                  <Text style={styles.evolutionName}>
                    {stage.name.charAt(0).toUpperCase() + stage.name.slice(1)}
                  </Text>
                </View>
              </React.Fragment>
            ))}
          </View>
        </View>
      ) : null}

      {/* Abilities */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Abilities</Text>
        {pokemon.abilities.map((ability) => (
          <View key={ability.name} style={styles.abilityRow}>
            <Text style={styles.abilityName}>
              {ability.name
                .split('-')
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ')}
            </Text>
            {ability.isHidden ? <Text style={styles.hiddenBadge}>Hidden</Text> : null}
          </View>
        ))}
      </View>

      {/* Movepool */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Movepool</Text>
        {pokemon.moves.slice(0, 50).map((move) => (
          <View key={`${move.name}-${move.learnMethod}`} style={styles.moveRow}>
            <Text style={styles.moveName}>
              {move.name
                .split('-')
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ')}
            </Text>
            <Text style={styles.moveMethod}>
              {move.learnMethod === 'level-up' && move.levelLearnedAt > 0
                ? `Lv. ${move.levelLearnedAt}`
                : move.learnMethod
                    .split('-')
                    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                    .join(' ')}
            </Text>
          </View>
        ))}
        {pokemon.moves.length > 50 && (
          <Text style={styles.moreText}>+{pokemon.moves.length - 50} more moves</Text>
        )}
      </View>
    </ScrollView>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
  },
  errorText: {
    fontSize: 16,
    color: '#d32f2f',
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  sprite: {
    width: 200,
    height: 200,
    resizeMode: 'contain',
  },
  name: {
    fontSize: 28,
    fontWeight: 'bold',
    marginTop: 8,
    color: '#222',
  },
  dexNumber: {
    fontSize: 14,
    color: '#888',
    marginTop: 2,
  },
  typesRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
    color: '#333',
  },
  totalStat: {
    fontSize: 12,
    fontWeight: '600',
    color: '#555',
    marginTop: 6,
    textAlign: 'right',
  },
  typeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  typeLabel: {
    width: 72,
    fontSize: 13,
    fontWeight: '600',
    color: '#555',
    paddingTop: 2,
  },
  badgesWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  evolutionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  evolutionStage: {
    alignItems: 'center',
    marginHorizontal: 4,
  },
  evolutionSprite: {
    width: 64,
    height: 64,
    resizeMode: 'contain',
  },
  evolutionName: {
    fontSize: 11,
    color: '#555',
    marginTop: 2,
  },
  evolutionArrow: {
    alignItems: 'center',
    marginHorizontal: 4,
  },
  arrowText: {
    fontSize: 20,
    color: '#999',
  },
  levelText: {
    fontSize: 9,
    color: '#888',
  },
  abilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  abilityName: {
    fontSize: 14,
    color: '#333',
  },
  hiddenBadge: {
    marginLeft: 8,
    fontSize: 10,
    color: '#fff',
    backgroundColor: '#9C27B0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
    overflow: 'hidden',
    fontWeight: '600',
  },
  moveRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f0f0f0',
  },
  moveName: {
    fontSize: 13,
    color: '#333',
    flex: 1,
  },
  moveMethod: {
    fontSize: 11,
    color: '#888',
    marginLeft: 8,
  },
  moreText: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    marginTop: 8,
  },
});
