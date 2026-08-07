import { describe, it, expect } from 'vitest';

import {
  signInSchema,
  teamSchema,
  pokemonBuildSchema,
  chatMessageSchema,
  battleEventSchema,
} from './schemas';

describe('signInSchema', () => {
  it('accepts valid credentials', () => {
    const result = signInSchema.safeParse({
      email: 'trainer@pokemon.com',
      password: 'Pikachu1',
    });
    expect(result.success).toBe(true);
  });

  it('rejects password without uppercase', () => {
    const result = signInSchema.safeParse({
      email: 'trainer@pokemon.com',
      password: 'pikachu1',
    });
    expect(result.success).toBe(false);
  });

  it('rejects password without lowercase', () => {
    const result = signInSchema.safeParse({
      email: 'trainer@pokemon.com',
      password: 'PIKACHU1',
    });
    expect(result.success).toBe(false);
  });

  it('rejects password without digit', () => {
    const result = signInSchema.safeParse({
      email: 'trainer@pokemon.com',
      password: 'Pikachuuu',
    });
    expect(result.success).toBe(false);
  });

  it('rejects password shorter than 8 chars', () => {
    const result = signInSchema.safeParse({
      email: 'trainer@pokemon.com',
      password: 'Pass1',
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid email', () => {
    const result = signInSchema.safeParse({
      email: 'not-an-email',
      password: 'Pikachu1',
    });
    expect(result.success).toBe(false);
  });
});

describe('pokemonBuildSchema', () => {
  const validBuild = {
    pokemonId: 25,
    name: 'Pikachu',
    moves: ['Thunderbolt', 'Volt Switch', 'Surf', 'Protect'],
    item: 'Light Ball',
    ability: 'Static',
    evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 },
    nature: 'Timid',
  };

  it('accepts a valid build', () => {
    const result = pokemonBuildSchema.safeParse(validBuild);
    expect(result.success).toBe(true);
  });

  it('rejects EV total exceeding 510', () => {
    const result = pokemonBuildSchema.safeParse({
      ...validBuild,
      evs: { hp: 252, atk: 252, def: 252, spa: 0, spd: 0, spe: 0 },
    });
    expect(result.success).toBe(false);
  });

  it('accepts EV total exactly 510', () => {
    const result = pokemonBuildSchema.safeParse({
      ...validBuild,
      evs: { hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 2 },
    });
    expect(result.success).toBe(true);
  });

  it('rejects pokemonId above 1025', () => {
    const result = pokemonBuildSchema.safeParse({
      ...validBuild,
      pokemonId: 1026,
    });
    expect(result.success).toBe(false);
  });

  it('rejects more than 4 moves', () => {
    const result = pokemonBuildSchema.safeParse({
      ...validBuild,
      moves: ['Move1', 'Move2', 'Move3', 'Move4', 'Move5'],
    });
    expect(result.success).toBe(false);
  });
});

describe('teamSchema', () => {
  const validTeam = {
    name: 'My VGC Team',
    format: 'vgc' as const,
    pokemon: [
      {
        pokemonId: 25,
        name: 'Pikachu',
        moves: ['Thunderbolt'],
        item: 'Light Ball',
        ability: 'Static',
        evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
        nature: 'Timid',
      },
    ],
  };

  it('accepts a valid team', () => {
    const result = teamSchema.safeParse(validTeam);
    expect(result.success).toBe(true);
  });

  it('rejects empty pokemon array', () => {
    const result = teamSchema.safeParse({ ...validTeam, pokemon: [] });
    expect(result.success).toBe(false);
  });

  it('rejects invalid format', () => {
    const result = teamSchema.safeParse({ ...validTeam, format: 'invalid' });
    expect(result.success).toBe(false);
  });

  it('rejects team name exceeding 50 chars', () => {
    const result = teamSchema.safeParse({
      ...validTeam,
      name: 'A'.repeat(51),
    });
    expect(result.success).toBe(false);
  });
});

describe('chatMessageSchema', () => {
  it('accepts valid message', () => {
    const result = chatMessageSchema.safeParse({ message: 'Hello' });
    expect(result.success).toBe(true);
  });

  it('accepts message with conversationId', () => {
    const result = chatMessageSchema.safeParse({
      message: 'Hello',
      conversationId: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(true);
  });

  it('rejects empty message', () => {
    const result = chatMessageSchema.safeParse({ message: '' });
    expect(result.success).toBe(false);
  });

  it('rejects message exceeding 2000 chars', () => {
    const result = chatMessageSchema.safeParse({ message: 'A'.repeat(2001) });
    expect(result.success).toBe(false);
  });
});

describe('battleEventSchema', () => {
  it('accepts valid battle event', () => {
    const result = battleEventSchema.safeParse({
      message: 'Pikachu used Thunderbolt',
      sessionId: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(true);
  });

  it('rejects missing sessionId', () => {
    const result = battleEventSchema.safeParse({
      message: 'Pikachu used Thunderbolt',
    });
    expect(result.success).toBe(false);
  });

  it('rejects message exceeding 500 chars', () => {
    const result = battleEventSchema.safeParse({
      message: 'A'.repeat(501),
      sessionId: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(false);
  });
});
