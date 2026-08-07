import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock react-native components
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Image: 'Image',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

// Mock the SlotGrid component
vi.mock('../../components/SlotGrid', () => ({
  SlotGrid: (props: unknown) => ({ type: 'SlotGrid', props }),
}));

// Mock TypeBadge
vi.mock('../../components/TypeBadge', () => ({
  TypeBadge: (props: unknown) => ({ type: 'TypeBadge', props }),
}));

// Mock uiStore
vi.mock('@/stores/uiStore', () => ({
  CompetitiveFormat: {},
}));

import type { TeamSlot, PokemonBuild } from '../../components/SlotGrid';
import type { TypeCoverageData } from '../../components/TeamCard';
import { TeamCard, TeamCardProps, calculateTypeCoverage } from '../../components/TeamCard';

function makePokemon(overrides: Partial<PokemonBuild> = {}): PokemonBuild {
  return {
    pokemonId: 25,
    name: 'pikachu',
    sprite: 'https://example.com/pikachu.png',
    moves: ['thunderbolt', 'volt-tackle', 'iron-tail', 'quick-attack'],
    item: 'light-ball',
    ability: 'static',
    evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
    nature: 'timid',
    ...overrides,
  };
}

function makeSlots(filledPositions: number[] = []): TeamSlot[] {
  return Array.from({ length: 6 }, (_, i) => ({
    position: i + 1,
    pokemon: filledPositions.includes(i + 1) ? makePokemon({ name: `pokemon-${i + 1}` }) : null,
  }));
}

function makeCoverage(overrides: Partial<TypeCoverageData> = {}): TypeCoverageData {
  return {
    offensiveCoverage: ['fire', 'grass', 'water'],
    defensiveWeaknesses: ['ground', 'ice'],
    ...overrides,
  };
}

describe('TeamCard', () => {
  let onSlotTap: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onSlotTap = vi.fn();
  });

  describe('rendering', () => {
    it('renders the team card with header showing format and slot count', () => {
      const result = TeamCard({
        slots: makeSlots([1, 2]),
        onSlotTap,
        typeCoverage: makeCoverage(),
        format: 'vgc',
        editable: true,
      });

      // Result should be a ScrollView
      expect(result).not.toBeNull();
      const content = result.props.children;
      // Content has: header, SlotGrid, and coverage section
      expect(content).toBeDefined();
    });

    it('displays the format badge with correct label', () => {
      const result = TeamCard({
        slots: makeSlots([1]),
        onSlotTap,
        typeCoverage: makeCoverage(),
        format: 'smogon_ou',
        editable: true,
      });

      // Find the format badge text in the component tree
      const content = result.props.children;
      const header = content[0]; // first child is the header View
      const headerRight = header.props.children[1]; // headerRight
      const formatBadge = headerRight.props.children[0]; // formatBadge Text
      expect(formatBadge.props.children).toBe('Smogon OU');
    });

    it('shows slot count as filled/6', () => {
      const result = TeamCard({
        slots: makeSlots([1, 2, 3]),
        onSlotTap,
        typeCoverage: makeCoverage(),
        format: 'vgc',
        editable: true,
      });

      const content = result.props.children;
      const header = content[0];
      const headerRight = header.props.children[1];
      const slotCount = headerRight.props.children[1];
      // React renders {filledCount}/6 as an array [number, string]
      expect(slotCount.props.children).toEqual([3, '/6']);
    });

    it('passes slots and onSlotTap to SlotGrid', () => {
      const slots = makeSlots([1, 4]);
      const result = TeamCard({
        slots,
        onSlotTap,
        typeCoverage: makeCoverage(),
        format: 'vgc',
        editable: true,
      });

      const content = result.props.children;
      const slotGrid = content[1]; // SlotGrid is second child
      expect(slotGrid.props.slots).toBe(slots);
      expect(slotGrid.props.onSlotTap).toBe(onSlotTap);
      expect(slotGrid.props.editable).toBe(true);
    });
  });

  describe('type coverage display', () => {
    it('shows type coverage section when team has at least one Pokémon', () => {
      const result = TeamCard({
        slots: makeSlots([1]),
        onSlotTap,
        typeCoverage: makeCoverage({ offensiveCoverage: ['fire'], defensiveWeaknesses: ['water'] }),
        format: 'vgc',
        editable: true,
      });

      const content = result.props.children;
      const coverageSection = content[2]; // third child is coverage section
      expect(coverageSection).not.toBeFalsy();
    });

    it('does not show type coverage section when team is empty', () => {
      const result = TeamCard({
        slots: makeSlots(),
        onSlotTap,
        typeCoverage: makeCoverage({ offensiveCoverage: [], defensiveWeaknesses: [] }),
        format: 'vgc',
        editable: true,
      });

      const content = result.props.children;
      const coverageSection = content[2]; // Should be falsy (conditional render)
      expect(coverageSection).toBeFalsy();
    });

    it('renders TypeBadge components for offensive coverage types', () => {
      const coverage = makeCoverage({ offensiveCoverage: ['fire', 'water', 'grass'] });
      const result = TeamCard({
        slots: makeSlots([1, 2]),
        onSlotTap,
        typeCoverage: coverage,
        format: 'vgc',
        editable: true,
      });

      const content = result.props.children;
      const coverageSection = content[2];
      // Coverage section contains: title, offensive row, defensive row
      const offensiveRow = coverageSection.props.children[1]; // first coverageRow
      // Inside the row: label + badges wrap
      const badgesWrap = offensiveRow.props.children[1];
      expect(badgesWrap.props.children).toHaveLength(3);
    });

    it('shows "None calculated" when offensive coverage is empty', () => {
      const coverage = makeCoverage({ offensiveCoverage: [] });
      const result = TeamCard({
        slots: makeSlots([1]),
        onSlotTap,
        typeCoverage: coverage,
        format: 'vgc',
        editable: true,
      });

      const content = result.props.children;
      const coverageSection = content[2];
      const offensiveRow = coverageSection.props.children[1];
      const noneText = offensiveRow.props.children[1];
      expect(noneText.props.children).toBe('None calculated');
    });

    it('shows "No shared weaknesses" when defensiveWeaknesses is empty', () => {
      const coverage = makeCoverage({ defensiveWeaknesses: [] });
      const result = TeamCard({
        slots: makeSlots([1]),
        onSlotTap,
        typeCoverage: coverage,
        format: 'vgc',
        editable: true,
      });

      const content = result.props.children;
      const coverageSection = content[2];
      const defensiveRow = coverageSection.props.children[2];
      const noneText = defensiveRow.props.children[1];
      expect(noneText.props.children).toBe('No shared weaknesses');
    });
  });

  describe('accessibility', () => {
    it('has accessibility label with filled count and format', () => {
      const result = TeamCard({
        slots: makeSlots([1, 2, 3]),
        onSlotTap,
        typeCoverage: makeCoverage(),
        format: 'battle_stadium',
        editable: true,
      });

      expect(result.props.accessibilityLabel).toBe(
        'Team card: 3 of 6 Pokémon, Battle Stadium format',
      );
    });
  });
});

describe('calculateTypeCoverage', () => {
  it('returns empty arrays for no filled slots', () => {
    const slots = makeSlots();
    const result = calculateTypeCoverage(slots);
    expect(result.offensiveCoverage).toEqual([]);
    expect(result.defensiveWeaknesses).toEqual([]);
  });

  it('returns empty arrays when pokemon have no inferable types', () => {
    // With current implementation, inferPokemonTypes returns [] since
    // PokemonBuild doesn't carry type info. The parent should pass pre-calculated coverage.
    const slots = makeSlots([1, 2, 3]);
    const result = calculateTypeCoverage(slots);
    expect(result.offensiveCoverage).toEqual([]);
    expect(result.defensiveWeaknesses).toEqual([]);
  });
});
