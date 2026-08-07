import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock react-native components
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Image: 'Image',
  Pressable: 'Pressable',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

import type { TeamSlot, PokemonBuild } from '../../components/SlotGrid';
import { SlotGrid } from '../../components/SlotGrid';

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

/**
 * Helper to render a child element returned from SlotGrid's map.
 * React elements with function types need to be invoked to get the actual rendered output.
 */
function renderChild(child: { type: Function; props: Record<string, unknown> }) {
  return child.type(child.props);
}

describe('SlotGrid', () => {
  let onSlotTap: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onSlotTap = vi.fn();
  });

  describe('rendering', () => {
    it('renders a View container with 6 children', () => {
      const slots = makeSlots();
      const result = SlotGrid({ slots, onSlotTap, editable: true });

      expect(result.type).toBe('View');
      expect(result.props.children).toHaveLength(6);
    });

    it('renders filled slots with Pokémon name in accessibility label', () => {
      const slots = makeSlots([1, 3]);
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      const children = result.props.children;

      // Render the filled slot at position 1
      const filledSlot1 = renderChild(children[0]);
      expect(filledSlot1.type).toBe('Pressable');
      expect(filledSlot1.props.accessibilityLabel).toContain('pokemon-1');

      // Render the filled slot at position 3
      const filledSlot3 = renderChild(children[2]);
      expect(filledSlot3.type).toBe('Pressable');
      expect(filledSlot3.props.accessibilityLabel).toContain('pokemon-3');
    });

    it('renders empty slots with add label', () => {
      const slots = makeSlots();
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      const children = result.props.children;

      for (let i = 0; i < 6; i++) {
        const rendered = renderChild(children[i]);
        expect(rendered.type).toBe('Pressable');
        expect(rendered.props.accessibilityLabel).toContain('Empty slot');
        expect(rendered.props.accessibilityLabel).toContain('Tap to add');
      }
    });

    it('normalizes to 6 slots when fewer are provided', () => {
      const slots: TeamSlot[] = [
        { position: 1, pokemon: makePokemon() },
        { position: 4, pokemon: makePokemon({ name: 'charizard' }) },
      ];
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      expect(result.props.children).toHaveLength(6);
    });
  });

  describe('interactions', () => {
    it('calls onSlotTap with position when an empty slot is tapped', () => {
      const slots = makeSlots();
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      const rendered = renderChild(result.props.children[2]);

      rendered.props.onPress();
      expect(onSlotTap).toHaveBeenCalledWith(3);
    });

    it('calls onSlotTap with position when a filled slot is tapped', () => {
      const slots = makeSlots([2]);
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      const rendered = renderChild(result.props.children[1]);

      rendered.props.onPress();
      expect(onSlotTap).toHaveBeenCalledWith(2);
    });

    it('disables empty slots when not editable', () => {
      const slots = makeSlots();
      const result = SlotGrid({ slots, onSlotTap, editable: false });
      const rendered = renderChild(result.props.children[0]);

      expect(rendered.props.disabled).toBe(true);
    });

    it('filled slots remain tappable when not editable (for viewing)', () => {
      const slots = makeSlots([1]);
      const result = SlotGrid({ slots, onSlotTap, editable: false });
      const rendered = renderChild(result.props.children[0]);

      rendered.props.onPress();
      expect(onSlotTap).toHaveBeenCalledWith(1);
    });
  });

  describe('accessibility', () => {
    it('grid container has accessibility label', () => {
      const slots = makeSlots();
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      expect(result.props.accessibilityLabel).toBe('Team slots');
    });

    it('empty slots have button role', () => {
      const slots = makeSlots();
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      const rendered = renderChild(result.props.children[0]);
      expect(rendered.props.accessibilityRole).toBe('button');
    });

    it('filled slots have button role', () => {
      const slots = makeSlots([1]);
      const result = SlotGrid({ slots, onSlotTap, editable: true });
      const rendered = renderChild(result.props.children[0]);
      expect(rendered.props.accessibilityRole).toBe('button');
    });
  });
});
