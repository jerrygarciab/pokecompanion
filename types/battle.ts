/**
 * Battle-related type definitions used by the Battle Assistant feature.
 * These types align with the design document's BattleState interfaces.
 */

import type { PokemonBuild } from './team';

/** An opponent Pokémon revealed during a battle session */
export interface OpponentPokemon {
  name: string;
  knownMoves: string[]; // max 4
  estimatedHpPercent: number; // 0-100
  status?: string;
}

/** Field conditions active during a battle */
export interface FieldConditions {
  weather: 'sun' | 'rain' | 'sand' | 'snow' | 'none';
  terrain: 'electric' | 'grassy' | 'misty' | 'psychic' | 'none';
  hazards: { userSide: string[]; opponentSide: string[] };
  screens: { userSide: string[]; opponentSide: string[] };
  speedModifiers: string[]; // e.g., 'Tailwind', 'Trick Room'
}

/** Full battle state tracked during an active session */
export interface BattleState {
  userTeam: PokemonBuild[];
  opponentRevealed: OpponentPokemon[];
  fieldConditions: FieldConditions;
  activeUserPokemon: number | null;
  activeOpponentPokemon: number | null;
}
