/**
 * Property 8: Add-to-team targets first empty slot
 *
 * For any team state with at least one empty slot, adding a Pokémon SHALL place
 * it in the lowest-numbered empty slot position. For any team state with all 6
 * slots filled, the add operation SHALL be rejected.
 *
 * Properties tested:
 * 1. For any team with at least one empty slot, addToTeam returns success with the lowest-numbered empty position
 * 2. For any team with all 6 slots filled, addToTeam returns failure with error message
 * 3. The returned position is always the lowest empty position (no higher empty exists below it)
 * 4. The result is deterministic for the same slot configuration
 *
 * **Validates: Requirements 5.4, 5.7**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import { findFirstEmptySlot, addToTeam } from '../../lib/teamSlotManager';
import type { TeamSlot, PokemonBuild } from '../../types/team';

// --- Generators ---

/** Generate a valid PokemonBuild */
const pokemonBuildArb: fc.Arbitrary<PokemonBuild> = fc.record({
  pokemonId: fc.integer({ min: 1, max: 1025 }),
  name: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz-'), {
    minLength: 3,
    maxLength: 12,
  }),
  sprite: fc.webUrl(),
  moves: fc.array(
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz-'), { minLength: 3, maxLength: 15 }),
    { minLength: 1, maxLength: 4 },
  ),
  item: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ '), {
    minLength: 3,
    maxLength: 20,
  }),
  ability: fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz-'), {
    minLength: 3,
    maxLength: 15,
  }),
  evs: fc.record({
    hp: fc.integer({ min: 0, max: 252 }),
    atk: fc.integer({ min: 0, max: 252 }),
    def: fc.integer({ min: 0, max: 252 }),
    spa: fc.integer({ min: 0, max: 252 }),
    spd: fc.integer({ min: 0, max: 252 }),
    spe: fc.integer({ min: 0, max: 252 }),
  }),
  nature: fc.constantFrom(
    'adamant',
    'jolly',
    'modest',
    'timid',
    'bold',
    'calm',
    'careful',
    'impish',
  ),
});

/**
 * Generate an arbitrary team state as an array of 6 slots where each slot
 * is either filled (has a PokemonBuild) or empty (pokemon is null).
 * The fill pattern is controlled by a boolean array.
 */
const teamSlotsArb: fc.Arbitrary<TeamSlot[]> = fc
  .tuple(fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean())
  .chain((fillPattern) =>
    fc
      .tuple(
        ...fillPattern.map((filled) =>
          filled
            ? pokemonBuildArb.map((p) => p as PokemonBuild | null)
            : fc.constant(null as PokemonBuild | null),
        ),
      )
      .map((pokemons) =>
        pokemons.map((pokemon, idx) => ({
          position: idx + 1,
          pokemon,
        })),
      ),
  );

/** Generate a team with at least one empty slot */
const teamWithEmptySlotArb: fc.Arbitrary<TeamSlot[]> = teamSlotsArb.filter((slots) =>
  slots.some((s) => s.pokemon === null),
);

/** Generate a fully-filled team (all 6 slots occupied) */
const fullTeamArb: fc.Arbitrary<TeamSlot[]> = fc
  .array(pokemonBuildArb, { minLength: 6, maxLength: 6 })
  .map((builds) =>
    builds.map((pokemon, idx) => ({
      position: idx + 1,
      pokemon,
    })),
  );

// --- Tests ---

describe('Property 8: Add-to-team targets first empty slot', () => {
  it('for any team with at least one empty slot, addToTeam returns success with the lowest-numbered empty position', () => {
    fc.assert(
      fc.property(teamWithEmptySlotArb, pokemonBuildArb, (slots, pokemon) => {
        const result = addToTeam(slots, pokemon);

        expect(result.success).toBe(true);
        expect(result.position).toBeDefined();
        expect(result.position).toBeGreaterThanOrEqual(1);
        expect(result.position).toBeLessThanOrEqual(6);

        // The position should be an empty slot
        const slotAtPosition = slots.find((s) => s.position === result.position);
        const isEmpty = !slotAtPosition || slotAtPosition.pokemon === null;
        expect(isEmpty).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it('for any team with all 6 slots filled, addToTeam returns failure with error message', () => {
    fc.assert(
      fc.property(fullTeamArb, pokemonBuildArb, (slots, pokemon) => {
        const result = addToTeam(slots, pokemon);

        expect(result.success).toBe(false);
        expect(result.error).toBeDefined();
        expect(typeof result.error).toBe('string');
        expect(result.error!.length).toBeGreaterThan(0);
        expect(result.position).toBeUndefined();
      }),
      { numRuns: 300 },
    );
  });

  it('the returned position is always the lowest empty position (no empty slot exists below it)', () => {
    fc.assert(
      fc.property(teamWithEmptySlotArb, pokemonBuildArb, (slots, pokemon) => {
        const result = addToTeam(slots, pokemon);

        expect(result.success).toBe(true);
        const assignedPosition = result.position!;

        // Verify no lower-numbered slot is empty
        for (let pos = 1; pos < assignedPosition; pos++) {
          const slotAtPos = slots.find((s) => s.position === pos);
          // The slot must exist AND have a pokemon (i.e., it's filled)
          expect(slotAtPos).toBeDefined();
          expect(slotAtPos!.pokemon).not.toBeNull();
        }
      }),
      { numRuns: 500 },
    );
  });

  it('the result is deterministic for the same slot configuration', () => {
    fc.assert(
      fc.property(teamSlotsArb, pokemonBuildArb, (slots, pokemon) => {
        const result1 = addToTeam(slots, pokemon);
        const result2 = addToTeam(slots, pokemon);

        expect(result1.success).toBe(result2.success);
        expect(result1.position).toBe(result2.position);
        expect(result1.error).toBe(result2.error);
      }),
      { numRuns: 300 },
    );
  });

  it('findFirstEmptySlot returns the same position that addToTeam assigns', () => {
    fc.assert(
      fc.property(teamWithEmptySlotArb, pokemonBuildArb, (slots, pokemon) => {
        const emptySlot = findFirstEmptySlot(slots);
        const result = addToTeam(slots, pokemon);

        expect(result.success).toBe(true);
        expect(result.position).toBe(emptySlot);
      }),
      { numRuns: 300 },
    );
  });

  it('findFirstEmptySlot returns null for a full team', () => {
    fc.assert(
      fc.property(fullTeamArb, (slots) => {
        const emptySlot = findFirstEmptySlot(slots);
        expect(emptySlot).toBeNull();
      }),
      { numRuns: 200 },
    );
  });
});
