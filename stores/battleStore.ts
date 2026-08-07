import { create } from 'zustand';

import type { BattleState, FieldConditions, OpponentPokemon } from '../types/battle';

/** Maximum number of opponent Pokémon that can be tracked */
const MAX_OPPONENT_POKEMON = 6;

/** Maximum number of known moves per opponent Pokémon */
const MAX_KNOWN_MOVES = 4;

/** Default field conditions at the start of a battle */
const DEFAULT_FIELD_CONDITIONS: FieldConditions = {
  weather: 'none',
  terrain: 'none',
  hazards: { userSide: [], opponentSide: [] },
  screens: { userSide: [], opponentSide: [] },
  speedModifiers: [],
};

export interface BattleStore {
  battleState: BattleState | null;
  sessionId: string | null;
  startSession: (teamId: string) => void;
  updateOpponent: (pokemon: OpponentPokemon) => void;
  updateField: (conditions: Partial<FieldConditions>) => void;
  endSession: () => void;
}

export const useBattleStore = create<BattleStore>((set, get) => ({
  battleState: null,
  sessionId: null,

  startSession: (teamId: string) => {
    set({
      sessionId: teamId,
      battleState: {
        userTeam: [],
        opponentRevealed: [],
        fieldConditions: { ...DEFAULT_FIELD_CONDITIONS },
        activeUserPokemon: null,
        activeOpponentPokemon: null,
      },
    });
  },

  updateOpponent: (pokemon: OpponentPokemon) => {
    const { battleState } = get();
    if (!battleState) return;

    // Clamp HP to 0-100%
    const clampedHp = Math.max(0, Math.min(100, pokemon.estimatedHpPercent));

    // Limit known moves to max 4
    const clampedMoves = pokemon.knownMoves.slice(0, MAX_KNOWN_MOVES);

    const clampedPokemon: OpponentPokemon = {
      ...pokemon,
      estimatedHpPercent: clampedHp,
      knownMoves: clampedMoves,
    };

    const existingIndex = battleState.opponentRevealed.findIndex((p) => p.name === pokemon.name);

    let updatedOpponents: OpponentPokemon[];

    if (existingIndex !== -1) {
      // Update existing entry - merge known moves (no duplicates, max 4)
      const existing = battleState.opponentRevealed[existingIndex];
      const mergedMoves = Array.from(
        new Set([...existing.knownMoves, ...clampedPokemon.knownMoves]),
      ).slice(0, MAX_KNOWN_MOVES);

      updatedOpponents = [...battleState.opponentRevealed];
      updatedOpponents[existingIndex] = {
        ...clampedPokemon,
        knownMoves: mergedMoves,
      };
    } else {
      // Add new Pokémon - enforce max 6 limit
      if (battleState.opponentRevealed.length >= MAX_OPPONENT_POKEMON) {
        return; // Cannot add more than 6 opponents
      }
      updatedOpponents = [...battleState.opponentRevealed, clampedPokemon];
    }

    set({
      battleState: {
        ...battleState,
        opponentRevealed: updatedOpponents,
      },
    });
  },

  updateField: (conditions: Partial<FieldConditions>) => {
    const { battleState } = get();
    if (!battleState) return;

    set({
      battleState: {
        ...battleState,
        fieldConditions: {
          ...battleState.fieldConditions,
          ...conditions,
        },
      },
    });
  },

  endSession: () => {
    set({
      battleState: null,
      sessionId: null,
    });
  },
}));
