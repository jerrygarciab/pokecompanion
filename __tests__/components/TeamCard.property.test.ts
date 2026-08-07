/**
 * Property 9: Type coverage calculation correctness
 *
 * Tests offensive coverage and defensive weakness calculations
 * for arbitrary team compositions using the extracted type coverage utilities.
 *
 * Properties:
 * 1. Offensive coverage for a team is the union of all types that any team member's
 *    types hit super-effectively (via OFFENSIVE_CHART)
 * 2. Defensive weaknesses are types that hit 2+ team members super-effectively
 *    (considering dual-typing)
 * 3. Empty teams produce empty coverage arrays
 * 4. Adding a Pokémon to the team can only increase or maintain offensive coverage
 *    (never decrease)
 * 5. Results are always subsets of the 18 known Pokémon types
 *
 * **Validates: Requirements 5.8**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import type { PokemonType, TypedTeamMember } from '../../lib/typeCoverage';
import {
  ALL_TYPES,
  OFFENSIVE_CHART,
  calculateTypeCoverageFromTeam,
  getWeaknessesForTypes,
  getOffensiveCoverageForTypes,
} from '../../lib/typeCoverage';

// --- Generators ---

/** Arbitrary valid Pokémon type */
const pokemonTypeArb: fc.Arbitrary<PokemonType> = fc.constantFrom(...ALL_TYPES);

/** Arbitrary typing (1 or 2 types, no duplicates) */
const typingArb: fc.Arbitrary<PokemonType[]> = fc.oneof(
  pokemonTypeArb.map((t) => [t]),
  fc
    .tuple(pokemonTypeArb, pokemonTypeArb)
    .filter(([a, b]) => a !== b)
    .map(([a, b]) => [a, b]),
);

/** Arbitrary team member with types */
const teamMemberArb: fc.Arbitrary<TypedTeamMember> = typingArb.map((types) => ({ types }));

/** Arbitrary team of 0-6 members */
const teamArb: fc.Arbitrary<TypedTeamMember[]> = fc.array(teamMemberArb, {
  minLength: 0,
  maxLength: 6,
});

/** Non-empty team (1-6 members) */
const nonEmptyTeamArb: fc.Arbitrary<TypedTeamMember[]> = fc.array(teamMemberArb, {
  minLength: 1,
  maxLength: 6,
});

// --- Property Tests ---

describe('Property 9: Type coverage calculation correctness', () => {
  it('offensive coverage is the union of all types hit super-effectively by any team member (Property 1)', () => {
    fc.assert(
      fc.property(teamArb, (team) => {
        const result = calculateTypeCoverageFromTeam(team);

        // Compute expected offensive coverage manually
        const expectedSet = new Set<PokemonType>();
        for (const member of team) {
          for (const type of member.types) {
            const hits = OFFENSIVE_CHART[type];
            if (hits) {
              hits.forEach((t) => expectedSet.add(t));
            }
          }
        }
        const expected = ALL_TYPES.filter((t) => expectedSet.has(t));

        expect(result.offensiveCoverage).toEqual(expected);
      }),
      { numRuns: 200 },
    );
  });

  it('defensive weaknesses are types that hit 2+ team members super-effectively (Property 2)', () => {
    fc.assert(
      fc.property(nonEmptyTeamArb, (team) => {
        const result = calculateTypeCoverageFromTeam(team);

        // Compute expected defensive weaknesses manually
        const weaknessCounts: Record<string, number> = {};
        for (const member of team) {
          const memberWeaknesses = getWeaknessesForTypes(member.types);
          for (const w of memberWeaknesses) {
            weaknessCounts[w] = (weaknessCounts[w] ?? 0) + 1;
          }
        }
        const expected = ALL_TYPES.filter((t) => (weaknessCounts[t] ?? 0) >= 2);

        expect(result.defensiveWeaknesses).toEqual(expected);
      }),
      { numRuns: 200 },
    );
  });

  it('empty teams produce empty coverage arrays (Property 3)', () => {
    const result = calculateTypeCoverageFromTeam([]);
    expect(result.offensiveCoverage).toEqual([]);
    expect(result.defensiveWeaknesses).toEqual([]);
  });

  it('adding a Pokémon to the team can only increase or maintain offensive coverage (Property 4)', () => {
    fc.assert(
      fc.property(teamArb, teamMemberArb, (team, newMember) => {
        const before = calculateTypeCoverageFromTeam(team);
        const after = calculateTypeCoverageFromTeam([...team, newMember]);

        // Every type in before.offensiveCoverage must also be in after.offensiveCoverage
        for (const type of before.offensiveCoverage) {
          expect(after.offensiveCoverage).toContain(type);
        }
        // After size >= before size (monotonically non-decreasing)
        expect(after.offensiveCoverage.length).toBeGreaterThanOrEqual(
          before.offensiveCoverage.length,
        );
      }),
      { numRuns: 200 },
    );
  });

  it('results are always subsets of the 18 known Pokémon types (Property 5)', () => {
    fc.assert(
      fc.property(teamArb, (team) => {
        const result = calculateTypeCoverageFromTeam(team);

        for (const type of result.offensiveCoverage) {
          expect(ALL_TYPES).toContain(type);
        }
        for (const type of result.defensiveWeaknesses) {
          expect(ALL_TYPES).toContain(type);
        }
      }),
      { numRuns: 200 },
    );
  });

  describe('getWeaknessesForTypes', () => {
    it('empty types produce no weaknesses', () => {
      expect(getWeaknessesForTypes([])).toEqual([]);
    });

    it('dual-typing with immunity cancels weakness (e.g. ghost immunity to fighting cancels dark weakness to fighting)', () => {
      // Dark is weak to fighting, but Ghost is immune to fighting
      // Dark/Ghost should NOT be weak to fighting
      const weaknesses = getWeaknessesForTypes(['dark', 'ghost']);
      expect(weaknesses).not.toContain('fighting');
    });

    it('weaknesses are always valid Pokémon types', () => {
      fc.assert(
        fc.property(typingArb, (types) => {
          const weaknesses = getWeaknessesForTypes(types);
          for (const w of weaknesses) {
            expect(ALL_TYPES).toContain(w);
          }
        }),
        { numRuns: 100 },
      );
    });
  });

  describe('getOffensiveCoverageForTypes', () => {
    it('normal type has no offensive coverage', () => {
      expect(getOffensiveCoverageForTypes(['normal'])).toEqual([]);
    });

    it('coverage is always a subset of ALL_TYPES', () => {
      fc.assert(
        fc.property(typingArb, (types) => {
          const coverage = getOffensiveCoverageForTypes(types);
          for (const t of coverage) {
            expect(ALL_TYPES).toContain(t);
          }
        }),
        { numRuns: 100 },
      );
    });

    it('dual-typing coverage is superset of each individual type coverage', () => {
      fc.assert(
        fc.property(
          pokemonTypeArb,
          pokemonTypeArb.filter((t) => t !== 'normal'), // ensure at least one has coverage
          (typeA, typeB) => {
            fc.pre(typeA !== typeB);
            const coverageA = new Set(getOffensiveCoverageForTypes([typeA]));
            const coverageBoth = new Set(getOffensiveCoverageForTypes([typeA, typeB]));
            for (const t of coverageA) {
              expect(coverageBoth.has(t)).toBe(true);
            }
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
