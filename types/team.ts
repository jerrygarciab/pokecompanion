/**
 * Team-related type definitions used across the PokéCompanion app.
 * These types align with the Zod schemas in api/_lib/schemas.ts
 * and the design document component interfaces.
 */

/** Competitive format identifiers */
export type CompetitiveFormat = 'vgc' | 'smogon_ou' | 'battle_stadium' | 'casual';

/** EV spread for a Pokémon (each stat 0-252, total ≤ 510) */
export interface EVSpread {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

/** A fully configured Pokémon build within a team slot */
export interface PokemonBuild {
  pokemonId: number;
  name: string;
  sprite: string;
  moves: string[]; // max 4
  item: string;
  ability: string;
  evs: EVSpread;
  nature: string;
}

/** A single team slot (position 1-6) that may or may not contain a Pokémon */
export interface TeamSlot {
  position: number; // 1-6
  pokemon: PokemonBuild | null;
}

/** Result of attempting to add a Pokémon to a team */
export interface AddToTeamResult {
  success: boolean;
  position?: number;
  error?: string;
}

/** Raw Pokémon data from MCP/PokeAPI used to generate a default build */
export interface PokemonMCPData {
  id: number;
  name: string;
  sprite: string;
  moves: Array<{ name: string; learnMethod: string }>;
  abilities: Array<{ name: string; isHidden: boolean }>;
  types: Array<{ name: string }>;
}
