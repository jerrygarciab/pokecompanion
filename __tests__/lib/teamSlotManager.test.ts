import { describe, expect, it } from 'vitest';

import {
  findFirstEmptySlot,
  addToTeam,
  generateDefaultBuild,
  isValidEVSpread,
} from '../../lib/teamSlotManager';
import type { TeamSlot, PokemonBuild, PokemonMCPData } from '../../types/team';

// --- Test helpers ---

function makeSlot(position: number, pokemon: PokemonBuild | null): TeamSlot {
  return { position, pokemon };
}

function makePokemonBuild(overrides: Partial<PokemonBuild> = {}): PokemonBuild {
  return {
    pokemonId: 25,
    name: 'pikachu',
    sprite: 'https://example.com/pikachu.png',
    moves: ['thunderbolt', 'quick-attack', 'iron-tail', 'volt-tackle'],
    item: 'Light Ball',
    ability: 'static',
    evs: { hp: 0, atk: 252, def: 0, spa: 252, spd: 0, spe: 4 },
    nature: 'hasty',
    ...overrides,
  };
}

function makeMCPData(overrides: Partial<PokemonMCPData> = {}): PokemonMCPData {
  return {
    id: 6,
    name: 'charizard',
    sprite: 'https://example.com/charizard.png',
    moves: [
      { name: 'flamethrower', learnMethod: 'level-up' },
      { name: 'air-slash', learnMethod: 'level-up' },
      { name: 'dragon-pulse', learnMethod: 'level-up' },
      { name: 'solar-beam', learnMethod: 'level-up' },
      { name: 'fire-blast', learnMethod: 'machine' },
      { name: 'earthquake', learnMethod: 'machine' },
    ],
    abilities: [
      { name: 'blaze', isHidden: false },
      { name: 'solar-power', isHidden: true },
    ],
    types: [{ name: 'fire' }, { name: 'flying' }],
    ...overrides,
  };
}

// --- findFirstEmptySlot ---

describe('findFirstEmptySlot', () => {
  it('returns 1 when team is completely empty (no slots)', () => {
    expect(findFirstEmptySlot([])).toBe(1);
  });

  it('returns 1 when all slots have null pokemon', () => {
    const slots: TeamSlot[] = [makeSlot(1, null), makeSlot(2, null), makeSlot(3, null)];
    expect(findFirstEmptySlot(slots)).toBe(1);
  });

  it('returns the first gap in positions', () => {
    const slots: TeamSlot[] = [makeSlot(1, makePokemonBuild()), makeSlot(3, makePokemonBuild())];
    // Position 2 is not present in the array → treated as empty
    expect(findFirstEmptySlot(slots)).toBe(2);
  });

  it('returns next empty slot when first slots are filled', () => {
    const slots: TeamSlot[] = [
      makeSlot(1, makePokemonBuild()),
      makeSlot(2, makePokemonBuild()),
      makeSlot(3, null),
    ];
    expect(findFirstEmptySlot(slots)).toBe(3);
  });

  it('returns null when all 6 slots are filled', () => {
    const slots: TeamSlot[] = Array.from({ length: 6 }, (_, i) =>
      makeSlot(i + 1, makePokemonBuild()),
    );
    expect(findFirstEmptySlot(slots)).toBeNull();
  });

  it('finds slot when positions are out of order', () => {
    const slots: TeamSlot[] = [
      makeSlot(3, makePokemonBuild()),
      makeSlot(1, makePokemonBuild()),
      makeSlot(5, makePokemonBuild()),
    ];
    expect(findFirstEmptySlot(slots)).toBe(2);
  });
});

// --- addToTeam ---

describe('addToTeam', () => {
  it('adds to position 1 on empty team', () => {
    const result = addToTeam([], makePokemonBuild());
    expect(result).toEqual({ success: true, position: 1 });
  });

  it('adds to first empty slot when some are filled', () => {
    const slots: TeamSlot[] = [makeSlot(1, makePokemonBuild()), makeSlot(2, makePokemonBuild())];
    const result = addToTeam(slots, makePokemonBuild());
    expect(result).toEqual({ success: true, position: 3 });
  });

  it('rejects with error when team is full', () => {
    const slots: TeamSlot[] = Array.from({ length: 6 }, (_, i) =>
      makeSlot(i + 1, makePokemonBuild()),
    );
    const result = addToTeam(slots, makePokemonBuild());
    expect(result.success).toBe(false);
    expect(result.error).toBe('Team is full (6/6). Remove a Pokémon to add another.');
    expect(result.position).toBeUndefined();
  });

  it('fills gap when middle slots are empty', () => {
    const slots: TeamSlot[] = [
      makeSlot(1, makePokemonBuild()),
      makeSlot(2, null),
      makeSlot(3, makePokemonBuild()),
    ];
    const result = addToTeam(slots, makePokemonBuild());
    expect(result).toEqual({ success: true, position: 2 });
  });
});

// --- generateDefaultBuild ---

describe('generateDefaultBuild', () => {
  it('generates a build with exactly 4 moves from level-up', () => {
    const data = makeMCPData();
    const build = generateDefaultBuild(data);
    expect(build.moves).toHaveLength(4);
    expect(build.moves).toEqual(['flamethrower', 'air-slash', 'dragon-pulse', 'solar-beam']);
  });

  it('falls back to non-level-up moves when fewer than 4 level-up moves', () => {
    const data = makeMCPData({
      moves: [
        { name: 'scratch', learnMethod: 'level-up' },
        { name: 'ember', learnMethod: 'level-up' },
        { name: 'flamethrower', learnMethod: 'machine' },
        { name: 'fire-blast', learnMethod: 'machine' },
      ],
    });
    const build = generateDefaultBuild(data);
    expect(build.moves).toHaveLength(4);
    expect(build.moves).toEqual(['scratch', 'ember', 'flamethrower', 'fire-blast']);
  });

  it('handles fewer than 4 total moves gracefully', () => {
    const data = makeMCPData({
      moves: [
        { name: 'splash', learnMethod: 'level-up' },
        { name: 'tackle', learnMethod: 'level-up' },
      ],
    });
    const build = generateDefaultBuild(data);
    expect(build.moves).toHaveLength(2);
    expect(build.moves).toEqual(['splash', 'tackle']);
  });

  it('selects first non-hidden ability', () => {
    const data = makeMCPData({
      abilities: [
        { name: 'blaze', isHidden: false },
        { name: 'solar-power', isHidden: true },
      ],
    });
    const build = generateDefaultBuild(data);
    expect(build.ability).toBe('blaze');
  });

  it('falls back to hidden ability when all are hidden', () => {
    const data = makeMCPData({
      abilities: [{ name: 'solar-power', isHidden: true }],
    });
    const build = generateDefaultBuild(data);
    expect(build.ability).toBe('solar-power');
  });

  it('produces EV spread with total ≤ 510', () => {
    const data = makeMCPData();
    const build = generateDefaultBuild(data);
    const total = Object.values(build.evs).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThanOrEqual(510);
  });

  it('produces EV spread with each stat between 0-252', () => {
    const data = makeMCPData();
    const build = generateDefaultBuild(data);
    for (const value of Object.values(build.evs)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(252);
    }
  });

  it('sets correct pokemonId, name, and sprite', () => {
    const data = makeMCPData();
    const build = generateDefaultBuild(data);
    expect(build.pokemonId).toBe(6);
    expect(build.name).toBe('charizard');
    expect(build.sprite).toBe('https://example.com/charizard.png');
  });

  it('assigns a default item', () => {
    const data = makeMCPData();
    const build = generateDefaultBuild(data);
    expect(build.item).toBeTruthy();
    expect(typeof build.item).toBe('string');
  });

  it('assigns a nature', () => {
    const data = makeMCPData();
    const build = generateDefaultBuild(data);
    expect(build.nature).toBeTruthy();
    expect(typeof build.nature).toBe('string');
  });

  it('does not include duplicate moves', () => {
    const data = makeMCPData({
      moves: [
        { name: 'flamethrower', learnMethod: 'level-up' },
        { name: 'flamethrower', learnMethod: 'machine' },
        { name: 'air-slash', learnMethod: 'level-up' },
        { name: 'air-slash', learnMethod: 'level-up' },
        { name: 'dragon-pulse', learnMethod: 'level-up' },
        { name: 'solar-beam', learnMethod: 'level-up' },
      ],
    });
    const build = generateDefaultBuild(data);
    const uniqueMoves = new Set(build.moves);
    expect(uniqueMoves.size).toBe(build.moves.length);
  });
});

// --- isValidEVSpread ---

describe('isValidEVSpread', () => {
  it('accepts a valid 252/252/4 spread', () => {
    expect(isValidEVSpread({ hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 0 })).toBe(true);
  });

  it('accepts all zeros', () => {
    expect(isValidEVSpread({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 })).toBe(true);
  });

  it('rejects total exceeding 510', () => {
    expect(isValidEVSpread({ hp: 252, atk: 252, def: 252, spa: 0, spd: 0, spe: 0 })).toBe(false);
  });

  it('rejects individual stat exceeding 252', () => {
    expect(isValidEVSpread({ hp: 253, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 })).toBe(false);
  });

  it('rejects negative values', () => {
    expect(isValidEVSpread({ hp: -1, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 })).toBe(false);
  });

  it('accepts max allowed total of 510', () => {
    expect(isValidEVSpread({ hp: 252, atk: 252, def: 4, spa: 0, spd: 2, spe: 0 })).toBe(true);
  });
});
