/**
 * Property 11: Battle state accumulation respects bounds
 *
 * For any sequence of battle events:
 * (a) the opponent team in BattleState SHALL contain at most 6 unique Pokémon,
 * (b) each opponent Pokémon SHALL have at most 4 known moves, and
 * (c) all HP estimates SHALL remain within the 0-100% range inclusive.
 * Duplicate reveal events for the same Pokémon SHALL not create duplicate entries.
 *
 * Properties tested:
 * 1. Max 6 opponent Pokémon — after any sequence of updateOpponent calls, opponentRevealed.length ≤ 6
 * 2. Max 4 moves per opponent Pokémon — knownMoves.length ≤ 4 for every opponent
 * 3. HP 0-100% — estimatedHpPercent is always within [0, 100]
 * 4. No duplicate entries — no two opponent Pokémon have the same name
 * 5. Duplicate reveals update existing entry rather than adding new
 *
 * **Validates: Requirements 8.1, 8.2, 8.3**
 */
import fc from 'fast-check';
import { describe, it, expect, beforeEach } from 'vitest';

import { useBattleStore } from '../../stores/battleStore';
import type { OpponentPokemon } from '../../types/battle';

// --- Generators ---

/** Generate a Pokémon name from a constrained set to encourage duplicates */
const pokemonNameArb: fc.Arbitrary<string> = fc.constantFrom(
  'Garchomp',
  'Pikachu',
  'Charizard',
  'Dragonite',
  'Tyranitar',
  'Metagross',
  'Salamence',
  'Togekiss',
  'Rotom',
  'Landorus',
);

/** Generate a move name */
const moveNameArb: fc.Arbitrary<string> = fc.constantFrom(
  'Earthquake',
  'Dragon Claw',
  'Swords Dance',
  'Flamethrower',
  'Thunderbolt',
  'Ice Beam',
  'Surf',
  'Psychic',
  'Shadow Ball',
  'Close Combat',
  'Iron Head',
  'Stone Edge',
);

/** Generate an HP value — intentionally wider than 0-100 to test clamping */
const hpArb: fc.Arbitrary<number> = fc.oneof(
  fc.integer({ min: 0, max: 100 }),
  fc.integer({ min: -50, max: 200 }),
);

/** Generate a single OpponentPokemon with random data */
const opponentPokemonArb: fc.Arbitrary<OpponentPokemon> = fc.record({
  name: pokemonNameArb,
  knownMoves: fc.array(moveNameArb, { minLength: 0, maxLength: 8 }),
  estimatedHpPercent: hpArb,
});

/** Generate a sequence of updateOpponent calls (1-20 calls) */
const updateSequenceArb: fc.Arbitrary<OpponentPokemon[]> = fc.array(opponentPokemonArb, {
  minLength: 1,
  maxLength: 20,
});

// --- Helper ---

/**
 * Apply a sequence of updateOpponent calls and return the final battle state.
 */
function applySequence(sequence: OpponentPokemon[]) {
  useBattleStore.getState().startSession('test-team');
  for (const pokemon of sequence) {
    useBattleStore.getState().updateOpponent(pokemon);
  }
  return useBattleStore.getState().battleState!;
}

// --- Tests ---

describe('Property 11: Battle state accumulation respects bounds', () => {
  beforeEach(() => {
    useBattleStore.setState({ battleState: null, sessionId: null });
  });

  it('max 6 opponent Pokémon — after any sequence of updateOpponent calls, opponentRevealed.length ≤ 6', () => {
    fc.assert(
      fc.property(updateSequenceArb, (sequence) => {
        const state = applySequence(sequence);

        expect(state.opponentRevealed.length).toBeLessThanOrEqual(6);
      }),
      { numRuns: 500 },
    );
  });

  it('max 4 moves per opponent Pokémon — knownMoves.length ≤ 4 for every opponent', () => {
    fc.assert(
      fc.property(updateSequenceArb, (sequence) => {
        const state = applySequence(sequence);

        for (const pokemon of state.opponentRevealed) {
          expect(pokemon.knownMoves.length).toBeLessThanOrEqual(4);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('HP 0-100% — estimatedHpPercent is always within [0, 100]', () => {
    fc.assert(
      fc.property(updateSequenceArb, (sequence) => {
        const state = applySequence(sequence);

        for (const pokemon of state.opponentRevealed) {
          expect(pokemon.estimatedHpPercent).toBeGreaterThanOrEqual(0);
          expect(pokemon.estimatedHpPercent).toBeLessThanOrEqual(100);
        }
      }),
      { numRuns: 500 },
    );
  });

  it('no duplicate entries — no two opponent Pokémon have the same name', () => {
    fc.assert(
      fc.property(updateSequenceArb, (sequence) => {
        const state = applySequence(sequence);

        const names = state.opponentRevealed.map((p) => p.name);
        const uniqueNames = new Set(names);
        expect(names.length).toBe(uniqueNames.size);
      }),
      { numRuns: 500 },
    );
  });

  it('duplicate reveals update existing entry rather than adding new', () => {
    fc.assert(
      fc.property(
        pokemonNameArb,
        fc.array(moveNameArb, { minLength: 1, maxLength: 4 }),
        fc.array(moveNameArb, { minLength: 1, maxLength: 4 }),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 0, max: 100 }),
        (sharedName, moves1, moves2, hp1, hp2) => {
          useBattleStore.getState().startSession('test-team');

          // Reveal the same Pokémon twice with different data
          const firstReveal: OpponentPokemon = {
            name: sharedName,
            knownMoves: moves1,
            estimatedHpPercent: hp1,
          };
          useBattleStore.getState().updateOpponent(firstReveal);

          const countAfterFirst = useBattleStore.getState().battleState!.opponentRevealed.length;

          const secondReveal: OpponentPokemon = {
            name: sharedName,
            knownMoves: moves2,
            estimatedHpPercent: hp2,
          };
          useBattleStore.getState().updateOpponent(secondReveal);

          const state = useBattleStore.getState().battleState!;

          // Count should not increase after duplicate reveal
          expect(state.opponentRevealed.length).toBe(countAfterFirst);

          // Only one entry with the shared name
          const matchingEntries = state.opponentRevealed.filter((p) => p.name === sharedName);
          expect(matchingEntries.length).toBe(1);

          // HP should reflect the second reveal
          expect(matchingEntries[0].estimatedHpPercent).toBe(hp2);
        },
      ),
      { numRuns: 300 },
    );
  });
});
