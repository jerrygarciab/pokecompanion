/**
 * Type coverage calculation utilities.
 * Extracted from TeamCard for testability and reuse.
 */

// The 18 canonical Pokémon types
export const ALL_TYPES = [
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
] as const;

export type PokemonType = (typeof ALL_TYPES)[number];

// --- Defensive type chart ---

export const TYPE_CHART: Record<
  PokemonType,
  { weaknesses: PokemonType[]; resistances: PokemonType[]; immunities: PokemonType[] }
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

// --- Offensive type chart (what types a move of a given type hits super-effectively) ---

export const OFFENSIVE_CHART: Record<PokemonType, PokemonType[]> = {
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

// --- Typed team member for calculations ---

export interface TypedTeamMember {
  types: PokemonType[];
}

export interface TypeCoverageResult {
  offensiveCoverage: PokemonType[];
  defensiveWeaknesses: PokemonType[];
}

/**
 * Get defensive weaknesses for a set of Pokémon types (considering dual-typing).
 * Calculates multipliers for each attacking type and returns those >= 2x.
 */
export function getWeaknessesForTypes(types: PokemonType[]): PokemonType[] {
  if (types.length === 0) return [];

  const multipliers: Record<string, number> = {};
  ALL_TYPES.forEach((t) => {
    multipliers[t] = 1;
  });

  for (const pokemonType of types) {
    const chart = TYPE_CHART[pokemonType];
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

  return ALL_TYPES.filter((type) => multipliers[type] >= 2);
}

/**
 * Get offensive coverage for a set of Pokémon types.
 * Returns the set of types that can be hit super-effectively via STAB.
 */
export function getOffensiveCoverageForTypes(types: PokemonType[]): PokemonType[] {
  const coverage = new Set<PokemonType>();
  for (const type of types) {
    const superEffective = OFFENSIVE_CHART[type];
    if (superEffective) {
      superEffective.forEach((t) => coverage.add(t));
    }
  }
  return ALL_TYPES.filter((t) => coverage.has(t)); // sorted by canonical order
}

/**
 * Calculate type coverage for a team composition.
 * - offensiveCoverage: union of all types any team member can hit super-effectively (via OFFENSIVE_CHART)
 * - defensiveWeaknesses: types that hit 2+ team members super-effectively (considering dual-typing)
 */
export function calculateTypeCoverageFromTeam(team: TypedTeamMember[]): TypeCoverageResult {
  if (team.length === 0) {
    return { offensiveCoverage: [], defensiveWeaknesses: [] };
  }

  // Offensive: union of all super-effective targets across team
  const offensiveSet = new Set<PokemonType>();
  for (const member of team) {
    for (const type of member.types) {
      const superEffective = OFFENSIVE_CHART[type];
      if (superEffective) {
        superEffective.forEach((t) => offensiveSet.add(t));
      }
    }
  }

  // Defensive: count how many team members are weak to each type
  const weaknessCounts: Record<string, number> = {};
  for (const member of team) {
    const weaknesses = getWeaknessesForTypes(member.types);
    for (const w of weaknesses) {
      weaknessCounts[w] = (weaknessCounts[w] ?? 0) + 1;
    }
  }

  const defensiveWeaknesses = ALL_TYPES.filter((type) => (weaknessCounts[type] ?? 0) >= 2);

  return {
    offensiveCoverage: ALL_TYPES.filter((t) => offensiveSet.has(t)),
    defensiveWeaknesses,
  };
}
