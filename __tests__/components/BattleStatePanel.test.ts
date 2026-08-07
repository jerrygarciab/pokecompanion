import { describe, it, expect, vi } from 'vitest';

// Mock react-native components
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

// Mock types/battle (re-export from component)
vi.mock('@/types/battle', () => ({}));

import { BattleStatePanel } from '../../components/BattleStatePanel';

interface BattleState {
  userTeam: Array<{
    pokemonId: number;
    name: string;
    sprite: string;
    moves: string[];
    item: string;
    ability: string;
    evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
    nature: string;
  }>;
  opponentRevealed: Array<{
    name: string;
    knownMoves: string[];
    estimatedHpPercent: number;
    status?: string;
  }>;
  fieldConditions: {
    weather: string;
    terrain: string;
    hazards: { userSide: string[]; opponentSide: string[] };
    screens: { userSide: string[]; opponentSide: string[] };
    speedModifiers: string[];
  };
  activeUserPokemon: number | null;
  activeOpponentPokemon: number | null;
}

describe('BattleStatePanel', () => {
  const emptyBattleState: BattleState = {
    userTeam: [],
    opponentRevealed: [],
    fieldConditions: {
      weather: 'none',
      terrain: 'none',
      hazards: { userSide: [], opponentSide: [] },
      screens: { userSide: [], opponentSide: [] },
      speedModifiers: [],
    },
    activeUserPokemon: null,
    activeOpponentPokemon: null,
  };

  const fullBattleState: BattleState = {
    userTeam: [
      {
        pokemonId: 6,
        name: 'Charizard',
        sprite: 'https://example.com/charizard.png',
        moves: ['Flamethrower', 'Air Slash', 'Dragon Pulse', 'Roost'],
        item: 'Choice Specs',
        ability: 'Solar Power',
        evs: { hp: 0, atk: 0, def: 4, spa: 252, spd: 0, spe: 252 },
        nature: 'Timid',
      },
      {
        pokemonId: 9,
        name: 'Blastoise',
        sprite: 'https://example.com/blastoise.png',
        moves: ['Hydro Pump', 'Ice Beam', 'Rapid Spin', 'Scald'],
        item: 'Leftovers',
        ability: 'Torrent',
        evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 4, spe: 0 },
        nature: 'Bold',
      },
    ],
    opponentRevealed: [
      {
        name: 'Garchomp',
        knownMoves: ['Earthquake', 'Dragon Claw'],
        estimatedHpPercent: 75,
      },
      {
        name: 'Toxapex',
        knownMoves: ['Scald', 'Recover', 'Haze'],
        estimatedHpPercent: 100,
        status: 'Poisoned',
      },
    ],
    fieldConditions: {
      weather: 'sun',
      terrain: 'grassy',
      hazards: { userSide: ['Stealth Rock'], opponentSide: ['Spikes', 'Toxic Spikes'] },
      screens: { userSide: ['Light Screen'], opponentSide: [] },
      speedModifiers: ['Tailwind'],
    },
    activeUserPokemon: 0,
    activeOpponentPokemon: 0,
  };

  it('should be a function component', () => {
    expect(typeof BattleStatePanel).toBe('function');
  });

  it('should render without crashing with empty battle state', () => {
    const result = BattleStatePanel({ battleState: emptyBattleState as any });
    expect(result).not.toBeNull();
  });

  it('should render without crashing with full battle state', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    expect(result).not.toBeNull();
  });

  it('should have accessibility label on root element', () => {
    const result = BattleStatePanel({ battleState: emptyBattleState as any });
    expect(result.props.accessibilityLabel).toBe('Battle state panel');
  });

  it('should show empty text when no team is selected', () => {
    const result = BattleStatePanel({ battleState: emptyBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('No team selected');
  });

  it('should show empty text when no opponent revealed', () => {
    const result = BattleStatePanel({ battleState: emptyBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('No Pokémon revealed yet');
  });

  it('should display user team Pokémon names', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Charizard');
    expect(content).toContain('Blastoise');
  });

  it('should display user Pokémon items', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Choice Specs');
    expect(content).toContain('Leftovers');
  });

  it('should display opponent revealed Pokémon names', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Garchomp');
    expect(content).toContain('Toxapex');
  });

  it('should display opponent HP percentages', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('75%');
    expect(content).toContain('100%');
  });

  it('should display opponent known moves', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Earthquake');
    expect(content).toContain('Dragon Claw');
    expect(content).toContain('Scald');
    expect(content).toContain('Recover');
  });

  it('should display opponent status conditions', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Poisoned');
  });

  it('should display opponent count', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    // The count is rendered as separate children: "Opponent (", 2, "/6 revealed)"
    expect(content).toContain('/6 revealed)');
    expect(content).toContain('Opponent (');
  });

  it('should display weather when active', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    // Weather sub-component receives the weather prop
    expect(content).toContain('"weather":"sun"');
  });

  it('should display terrain when active', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    // Terrain sub-component receives the terrain prop
    expect(content).toContain('"terrain":"grassy"');
  });

  it('should display hazards', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Stealth Rock');
    expect(content).toContain('Spikes');
    expect(content).toContain('Toxic Spikes');
  });

  it('should display screens', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Light Screen');
  });

  it('should display speed modifiers', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Tailwind');
  });

  it('should not render field conditions section when no conditions active', () => {
    const result = BattleStatePanel({ battleState: emptyBattleState as any });
    const content = JSON.stringify(result);
    expect(content).not.toContain('Field Conditions');
  });

  it('should render field conditions section when conditions are active', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Field Conditions');
  });

  it('should indicate active user Pokémon with arrow marker', () => {
    const result = BattleStatePanel({ battleState: fullBattleState as any });
    const content = JSON.stringify(result);
    expect(content).toContain('▶');
  });
});
