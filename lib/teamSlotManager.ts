/**
 * Team slot management logic.
 * Handles adding Pokémon to the first empty slot and generating default builds
 * from MCP/PokeAPI data.
 *
 * Requirements: 5.4, 5.7, 4.8
 */

import type {
  TeamSlot,
  PokemonBuild,
  AddToTeamResult,
  PokemonMCPData,
  EVSpread,
} from '../types/team';

/** Maximum team size */
const MAX_TEAM_SIZE = 6;

/** Maximum total EV points allowed */
const MAX_TOTAL_EVS = 510;

/**
 * Finds the first empty slot (lowest position number) in the team.
 * Returns the position (1-6) or null if all slots are filled.
 */
export function findFirstEmptySlot(slots: TeamSlot[]): number | null {
  for (let i = 1; i <= MAX_TEAM_SIZE; i++) {
    const slot = slots.find((s) => s.position === i);
    if (!slot || !slot.pokemon) return i;
  }
  return null;
}

/**
 * Adds a Pokémon build to the first empty slot in the team.
 * Returns success with the assigned position, or an error if the team is full.
 */
export function addToTeam(slots: TeamSlot[], pokemon: PokemonBuild): AddToTeamResult {
  const position = findFirstEmptySlot(slots);
  if (position === null) {
    return {
      success: false,
      error: 'Team is full (6/6). Remove a Pokémon to add another.',
    };
  }
  return { success: true, position };
}

/**
 * Generates a default competitive build for a Pokémon from MCP data:
 * - 4 moves: first 4 level-up moves, falling back to any available moves
 * - 1 ability: first non-hidden ability (falls back to first available)
 * - 1 item: format-appropriate default item
 * - EV spread: 252/252/4 across highest base stats pattern, total ≤ 510
 * - Nature: "adamant" default (neutral choice)
 */
export function generateDefaultBuild(pokemonData: PokemonMCPData): PokemonBuild {
  const moves = selectDefaultMoves(pokemonData.moves);
  const ability = selectDefaultAbility(pokemonData.abilities);
  const evs = generateDefaultEVSpread();

  return {
    pokemonId: pokemonData.id,
    name: pokemonData.name,
    sprite: pokemonData.sprite,
    moves,
    item: 'Leftovers', // Safe default item for any format
    ability,
    evs,
    nature: 'adamant',
  };
}

/**
 * Selects up to 4 default moves from the Pokémon's movepool.
 * Prioritizes level-up moves, then falls back to any available moves.
 */
function selectDefaultMoves(moves: Array<{ name: string; learnMethod: string }>): string[] {
  // Prefer level-up moves as they represent the Pokémon's natural movepool
  const levelUpMoves = moves.filter((m) => m.learnMethod === 'level-up');
  const otherMoves = moves.filter((m) => m.learnMethod !== 'level-up');

  const selected: string[] = [];
  const seen = new Set<string>();

  // Take from level-up moves first
  for (const move of levelUpMoves) {
    if (selected.length >= 4) break;
    if (!seen.has(move.name)) {
      seen.add(move.name);
      selected.push(move.name);
    }
  }

  // Fill remaining slots from other moves if needed
  for (const move of otherMoves) {
    if (selected.length >= 4) break;
    if (!seen.has(move.name)) {
      seen.add(move.name);
      selected.push(move.name);
    }
  }

  return selected;
}

/**
 * Selects the default ability: first non-hidden ability, or first available.
 */
function selectDefaultAbility(abilities: Array<{ name: string; isHidden: boolean }>): string {
  const nonHidden = abilities.find((a) => !a.isHidden);
  if (nonHidden) return nonHidden.name;
  // Fallback to first ability if all are hidden (unlikely but safe)
  return abilities[0]?.name ?? 'unknown';
}

/**
 * Generates a standard 252/252/4 EV spread.
 * Allocates 252 to HP and Speed with 4 in Attack.
 * This is a common safe spread; total = 508 which is ≤ 510.
 */
function generateDefaultEVSpread(): EVSpread {
  return {
    hp: 252,
    atk: 4,
    def: 0,
    spa: 0,
    spd: 0,
    spe: 252,
  };
}

/**
 * Validates that an EV spread does not exceed the maximum total.
 */
export function isValidEVSpread(evs: EVSpread): boolean {
  const total = evs.hp + evs.atk + evs.def + evs.spa + evs.spd + evs.spe;
  return (
    total <= MAX_TOTAL_EVS &&
    evs.hp >= 0 &&
    evs.hp <= 252 &&
    evs.atk >= 0 &&
    evs.atk <= 252 &&
    evs.def >= 0 &&
    evs.def <= 252 &&
    evs.spa >= 0 &&
    evs.spa <= 252 &&
    evs.spd >= 0 &&
    evs.spd <= 252 &&
    evs.spe >= 0 &&
    evs.spe <= 252
  );
}
