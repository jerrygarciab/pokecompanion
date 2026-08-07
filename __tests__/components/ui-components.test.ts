/**
 * Consolidated UI component tests covering gaps in existing test files.
 * Validates: Requirements 5.8 (type coverage), 8.4 (battle state sidebar), 12.1 (breakpoint transitions)
 *
 * Existing coverage is in:
 * - __tests__/components/TeamCard.test.ts (Req 5.8 partial)
 * - __tests__/components/BattleStatePanel.test.ts (Req 8.4 partial)
 * - __tests__/components/ResponsiveLayout.test.ts (Req 12.1 partial)
 * - __tests__/components/ChatView.test.ts (ChatView partial)
 *
 * This file covers boundary cases and scenarios not addressed above.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---

vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Image: 'Image',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  FlatList: 'FlatList',
  TextInput: 'TextInput',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

vi.mock('../../components/SlotGrid', () => ({
  SlotGrid: (props: unknown) => ({ type: 'SlotGrid', props }),
}));

vi.mock('../../components/TypeBadge', () => ({
  TypeBadge: (props: unknown) => ({ type: 'TypeBadge', props }),
}));

vi.mock('@/stores/uiStore', () => ({
  CompetitiveFormat: {},
}));

vi.mock('@/types/battle', () => ({}));

const mockUseBreakpoint = vi.fn();
vi.mock('../../hooks/useBreakpoint', () => ({
  useBreakpoint: (...args: unknown[]) => mockUseBreakpoint(...args),
}));

// Mock React hooks for ChatView tests
let mockInputText = '';
let mockSetInputText = vi.fn();
const mockScrollToEnd = vi.fn();

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
    useState: (initial: unknown) => {
      if (initial === '') {
        return [mockInputText, mockSetInputText];
      }
      return [initial, vi.fn()];
    },
    useRef: () => ({ current: { scrollToEnd: mockScrollToEnd } }),
    useCallback: (fn: Function) => fn,
  };
});

import React from 'react';

import { BattleStatePanel } from '../../components/BattleStatePanel';
import type { ChatMessage, ChatViewProps } from '../../components/ChatView';
import { ChatView } from '../../components/ChatView';
import { ResponsiveLayout } from '../../components/ResponsiveLayout';
import type { TeamSlot, PokemonBuild } from '../../components/SlotGrid';
import { TeamCard, TeamCardProps } from '../../components/TeamCard';
import type { TypeCoverageData } from '../../components/TeamCard';

// --- Test Helpers ---

function makePokemon(overrides: Partial<PokemonBuild> = {}): PokemonBuild {
  return {
    pokemonId: 25,
    name: 'Pikachu',
    sprite: 'https://example.com/pikachu.png',
    moves: ['Thunderbolt', 'Volt Tackle', 'Iron Tail', 'Quick Attack'],
    item: 'Light Ball',
    ability: 'Static',
    evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
    nature: 'Timid',
    ...overrides,
  };
}

function makeSlots(filledPositions: number[] = []): TeamSlot[] {
  return Array.from({ length: 6 }, (_, i) => ({
    position: i + 1,
    pokemon: filledPositions.includes(i + 1)
      ? makePokemon({ pokemonId: i + 1, name: `Pokemon-${i + 1}` })
      : null,
  }));
}

function makeCoverage(overrides: Partial<TypeCoverageData> = {}): TypeCoverageData {
  return {
    offensiveCoverage: ['fire', 'grass', 'water'],
    defensiveWeaknesses: ['ground', 'ice'],
    ...overrides,
  };
}

function makeBattleState(overrides: Record<string, unknown> = {}) {
  return {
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
    ...overrides,
  };
}

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 'msg-1',
    role: 'assistant',
    content: 'Hello!',
    timestamp: new Date('2024-01-01T00:00:00Z'),
    ...overrides,
  };
}

function defaultChatProps(overrides: Partial<ChatViewProps> = {}): ChatViewProps {
  return {
    messages: [],
    onSendMessage: vi.fn(),
    onActionButton: vi.fn(),
    isLoading: false,
    ...overrides,
  };
}

// =============================================================================
// TeamCard — Requirement 5.8: Type coverage display with various slot configs
// =============================================================================

describe('TeamCard — slot configurations and type coverage (Req 5.8)', () => {
  const onSlotTap = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders correctly with a single filled slot', () => {
    const slots = makeSlots([1]);
    const result = TeamCard({
      slots,
      onSlotTap,
      typeCoverage: makeCoverage({
        offensiveCoverage: ['electric'],
        defensiveWeaknesses: ['ground'],
      }),
      format: 'vgc',
      editable: true,
    });

    expect(result).not.toBeNull();
    const content = result.props.children;
    const header = content[0];
    const headerRight = header.props.children[1];
    const slotCount = headerRight.props.children[1];
    expect(slotCount.props.children).toEqual([1, '/6']);
  });

  it('renders correctly with all 6 slots filled', () => {
    const slots = makeSlots([1, 2, 3, 4, 5, 6]);
    const result = TeamCard({
      slots,
      onSlotTap,
      typeCoverage: makeCoverage({
        offensiveCoverage: ['fire', 'water', 'grass', 'electric', 'ice', 'fighting'],
        defensiveWeaknesses: ['rock', 'ground'],
      }),
      format: 'smogon_ou',
      editable: true,
    });

    const content = result.props.children;
    const header = content[0];
    const headerRight = header.props.children[1];
    const slotCount = headerRight.props.children[1];
    expect(slotCount.props.children).toEqual([6, '/6']);
  });

  it('shows type coverage section with all 6 slots filled', () => {
    const slots = makeSlots([1, 2, 3, 4, 5, 6]);
    const coverage = makeCoverage({
      offensiveCoverage: ['fire', 'water', 'grass', 'electric', 'ice'],
      defensiveWeaknesses: ['rock', 'ground', 'fighting'],
    });
    const result = TeamCard({
      slots,
      onSlotTap,
      typeCoverage: coverage,
      format: 'vgc',
      editable: true,
    });

    const content = result.props.children;
    const coverageSection = content[2];
    expect(coverageSection).not.toBeFalsy();
    // Offensive coverage badges
    const offensiveRow = coverageSection.props.children[1];
    const offensiveBadgesWrap = offensiveRow.props.children[1];
    expect(offensiveBadgesWrap.props.children).toHaveLength(5);
    // Defensive weakness badges
    const defensiveRow = coverageSection.props.children[2];
    const defensiveBadgesWrap = defensiveRow.props.children[1];
    expect(defensiveBadgesWrap.props.children).toHaveLength(3);
  });

  it('passes editable=false to SlotGrid when not editable', () => {
    const slots = makeSlots([1, 2]);
    const result = TeamCard({
      slots,
      onSlotTap,
      typeCoverage: makeCoverage(),
      format: 'casual',
      editable: false,
    });

    const content = result.props.children;
    const slotGrid = content[1];
    expect(slotGrid.props.editable).toBe(false);
  });

  it('renders all format labels correctly', () => {
    const formats: Array<{ format: string; label: string }> = [
      { format: 'vgc', label: 'VGC' },
      { format: 'smogon_ou', label: 'Smogon OU' },
      { format: 'battle_stadium', label: 'Battle Stadium' },
      { format: 'casual', label: 'Casual' },
    ];

    for (const { format, label } of formats) {
      const result = TeamCard({
        slots: makeSlots([1]),
        onSlotTap,
        typeCoverage: makeCoverage(),
        format: format as any,
        editable: true,
      });

      const content = result.props.children;
      const header = content[0];
      const headerRight = header.props.children[1];
      const formatBadge = headerRight.props.children[0];
      expect(formatBadge.props.children).toBe(label);
    }
  });
});

// =============================================================================
// BattleStatePanel — Requirement 8.4: Battle state with various states
// =============================================================================

describe('BattleStatePanel — boundary battle states (Req 8.4)', () => {
  it('renders with maximum 6 opponent Pokémon revealed', () => {
    const opponents = Array.from({ length: 6 }, (_, i) => ({
      name: `Opponent-${i + 1}`,
      knownMoves: ['Move A'],
      estimatedHpPercent: 50 + i * 10,
    }));

    const state = makeBattleState({ opponentRevealed: opponents });
    const result = BattleStatePanel({ battleState: state as any });
    const content = JSON.stringify(result);

    for (let i = 1; i <= 6; i++) {
      expect(content).toContain(`Opponent-${i}`);
    }
    // React renders the count as separate children: "Opponent (", 6, "/6 revealed)"
    expect(content).toContain('Opponent (');
    expect(content).toContain('/6 revealed)');
    // Verify it's specifically 6 opponents by checking the array contains the number 6
    expect(content).toContain('"children":["Opponent (",6,"/6 revealed)"]');
  });

  it('renders opponent Pokémon with maximum 4 known moves', () => {
    const state = makeBattleState({
      opponentRevealed: [
        {
          name: 'Greninja',
          knownMoves: ['Surf', 'Ice Beam', 'Dark Pulse', 'U-turn'],
          estimatedHpPercent: 80,
        },
      ],
    });

    const result = BattleStatePanel({ battleState: state as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Surf');
    expect(content).toContain('Ice Beam');
    expect(content).toContain('Dark Pulse');
    expect(content).toContain('U-turn');
  });

  it('renders opponent at 0% HP', () => {
    const state = makeBattleState({
      opponentRevealed: [{ name: 'Fainted-Mon', knownMoves: [], estimatedHpPercent: 0 }],
    });

    const result = BattleStatePanel({ battleState: state as any });
    const content = JSON.stringify(result);
    expect(content).toContain('0%');
    expect(content).toContain('Fainted-Mon');
  });

  it('renders opponent at exactly 100% HP', () => {
    const state = makeBattleState({
      opponentRevealed: [{ name: 'Fresh-Mon', knownMoves: ['Tackle'], estimatedHpPercent: 100 }],
    });

    const result = BattleStatePanel({ battleState: state as any });
    const content = JSON.stringify(result);
    expect(content).toContain('100%');
    expect(content).toContain('Fresh-Mon');
  });

  it('renders multiple field conditions simultaneously', () => {
    const state = makeBattleState({
      fieldConditions: {
        weather: 'rain',
        terrain: 'electric',
        hazards: { userSide: ['Stealth Rock', 'Spikes'], opponentSide: ['Toxic Spikes'] },
        screens: { userSide: ['Reflect', 'Light Screen'], opponentSide: ['Aurora Veil'] },
        speedModifiers: ['Trick Room', 'Tailwind'],
      },
    });

    const result = BattleStatePanel({ battleState: state as any });
    const content = JSON.stringify(result);
    expect(content).toContain('Field Conditions');
    expect(content).toContain('Stealth Rock');
    expect(content).toContain('Spikes');
    expect(content).toContain('Toxic Spikes');
    expect(content).toContain('Reflect');
    expect(content).toContain('Light Screen');
    expect(content).toContain('Aurora Veil');
    expect(content).toContain('Trick Room');
    expect(content).toContain('Tailwind');
  });

  it('indicates active opponent Pokémon with arrow marker', () => {
    const state = makeBattleState({
      opponentRevealed: [
        { name: 'Inactive-Mon', knownMoves: [], estimatedHpPercent: 100 },
        { name: 'Active-Mon', knownMoves: [], estimatedHpPercent: 50 },
      ],
      activeOpponentPokemon: 1,
    });

    const result = BattleStatePanel({ battleState: state as any });
    const content = JSON.stringify(result);
    expect(content).toContain('▶');
  });

  it('renders full user team of 6 with active indicator', () => {
    const userTeam = Array.from({ length: 6 }, (_, i) => ({
      pokemonId: i + 1,
      name: `Ally-${i + 1}`,
      sprite: `https://example.com/${i + 1}.png`,
      moves: ['Move1', 'Move2', 'Move3', 'Move4'],
      item: `Item-${i + 1}`,
      ability: 'Ability',
      evs: { hp: 252, atk: 0, def: 0, spa: 252, spd: 4, spe: 0 },
      nature: 'Modest',
    }));

    const state = makeBattleState({ userTeam, activeUserPokemon: 3 });
    const result = BattleStatePanel({ battleState: state as any });
    const content = JSON.stringify(result);

    for (let i = 1; i <= 6; i++) {
      expect(content).toContain(`Ally-${i}`);
      expect(content).toContain(`Item-${i}`);
    }
    expect(content).toContain('▶');
  });
});

// =============================================================================
// ResponsiveLayout — Requirement 12.1: Breakpoint transitions (767px → 768px)
// =============================================================================

describe('ResponsiveLayout — breakpoint transitions (Req 12.1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders mobile layout at 767px (below breakpoint)', () => {
    mockUseBreakpoint.mockReturnValue({ isDesktop: false, isMobile: true, width: 767 });

    const master = React.createElement('div', { key: 'master' }, 'Master');
    const detail = React.createElement('div', { key: 'detail' }, 'Detail');

    const result = ResponsiveLayout({
      desktopLayout: 'master-detail',
      masterContent: master,
      detailContent: detail,
    });

    // Mobile: only master content visible
    expect(result.props.children).toBe(master);
  });

  it('renders desktop layout at exactly 768px (at breakpoint)', () => {
    mockUseBreakpoint.mockReturnValue({ isDesktop: true, isMobile: false, width: 768 });

    const master = React.createElement('div', { key: 'master' }, 'Master');
    const detail = React.createElement('div', { key: 'detail' }, 'Detail');

    const result = ResponsiveLayout({
      desktopLayout: 'master-detail',
      masterContent: master,
      detailContent: detail,
    });

    // Desktop: both panels visible
    expect(result.props.children).toHaveLength(2);
  });

  it('transition from 767px to 768px switches from mobile to desktop', () => {
    // Simulate 767px
    mockUseBreakpoint.mockReturnValue({ isDesktop: false, isMobile: true, width: 767 });
    const master = React.createElement('div', { key: 'master' }, 'Master');
    const detail = React.createElement('div', { key: 'detail' }, 'Detail');

    const mobileResult = ResponsiveLayout({
      desktopLayout: 'master-detail',
      masterContent: master,
      detailContent: detail,
    });
    expect(mobileResult.props.children).toBe(master);

    // Simulate 768px (viewport crosses breakpoint)
    mockUseBreakpoint.mockReturnValue({ isDesktop: true, isMobile: false, width: 768 });

    const desktopResult = ResponsiveLayout({
      desktopLayout: 'master-detail',
      masterContent: master,
      detailContent: detail,
    });
    expect(desktopResult.props.children).toHaveLength(2);
  });

  it('chat-sidebar mode shows sidebar at 768px and hides at 767px', () => {
    const chat = React.createElement('div', { key: 'chat' }, 'Chat');
    const sidebar = React.createElement('div', { key: 'sidebar' }, 'Sidebar');

    // At 767px: mobile, only chat visible
    mockUseBreakpoint.mockReturnValue({ isDesktop: false, isMobile: true, width: 767 });
    const mobileResult = ResponsiveLayout({
      desktopLayout: 'chat-sidebar',
      masterContent: chat,
      detailContent: sidebar,
    });
    expect(mobileResult.props.children).toBe(chat);

    // At 768px: desktop, both panels visible
    mockUseBreakpoint.mockReturnValue({ isDesktop: true, isMobile: false, width: 768 });
    const desktopResult = ResponsiveLayout({
      desktopLayout: 'chat-sidebar',
      masterContent: chat,
      detailContent: sidebar,
    });
    expect(desktopResult.props.children).toHaveLength(2);
  });

  it('passes the default breakpoint of 768 to useBreakpoint', () => {
    mockUseBreakpoint.mockReturnValue({ isDesktop: true, isMobile: false, width: 800 });
    const master = React.createElement('div', { key: 'master' }, 'Master');
    const detail = React.createElement('div', { key: 'detail' }, 'Detail');

    ResponsiveLayout({
      desktopLayout: 'master-detail',
      masterContent: master,
      detailContent: detail,
    });

    expect(mockUseBreakpoint).toHaveBeenCalledWith(768);
  });
});

// =============================================================================
// ChatView — Message rendering and action buttons (additional coverage)
// =============================================================================

describe('ChatView — system messages and teamCard data', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInputText = '';
    mockSetInputText = vi.fn();
  });

  it('renders system messages with appropriate styling', () => {
    const messages = [
      makeMessage({ id: 'sys1', role: 'system', content: 'Welcome to team builder!' }),
    ];

    const result = ChatView(defaultChatProps({ messages }));
    const flatList = result.props.children[0];
    const renderItem = flatList.props.renderItem;
    const rendered = renderItem({ item: messages[0] });

    // System messages should render — invoke MessageBubble
    const bubble = rendered.type(rendered.props);
    // System messages are aligned left (not user)
    const rowStyles = bubble.props.style;
    const hasLeftAlignment = Array.isArray(rowStyles)
      ? rowStyles.some((s: Record<string, unknown>) => s && s.alignSelf === 'flex-start')
      : rowStyles?.alignSelf === 'flex-start';
    expect(hasLeftAlignment).toBe(true);
  });

  it('passes messages with teamCard data through to FlatList', () => {
    const messages = [
      makeMessage({
        id: 'tc1',
        role: 'assistant',
        content: 'Here is your suggested Pokémon:',
        teamCard: {
          pokemonId: 6,
          name: 'Charizard',
          moves: ['Flamethrower', 'Air Slash', 'Dragon Pulse', 'Roost'],
          item: 'Choice Specs',
          ability: 'Solar Power',
          evs: { hp: 0, atk: 0, def: 4, spa: 252, spd: 0, spe: 252 },
          nature: 'Timid',
        },
      }),
    ];

    const result = ChatView(defaultChatProps({ messages }));
    const flatList = result.props.children[0];
    expect(flatList.props.data[0].teamCard).toBeDefined();
    expect(flatList.props.data[0].teamCard!.name).toBe('Charizard');
  });

  it('renders multiple action buttons for assistant messages', () => {
    const messages = [
      makeMessage({
        id: 'multi-btn',
        role: 'assistant',
        content: 'I suggest Garchomp:',
        actionButtons: [
          { label: 'Add to Team', action: 'add_to_team', context: { pokemonId: 445 } },
          { label: 'Show Alternatives', action: 'show_alternatives', context: {} },
          { label: 'Why?', action: 'explain', context: {} },
        ],
      }),
    ];

    const onActionButton = vi.fn();
    const result = ChatView(defaultChatProps({ messages, onActionButton }));
    const flatList = result.props.children[0];
    const renderItem = flatList.props.renderItem;
    const rendered = renderItem({ item: messages[0] });
    const bubble = rendered.type(rendered.props);

    // The action buttons row should be the second child
    const children = bubble.props.children;
    const actionElement = Array.isArray(children) ? children[1] : null;
    expect(actionElement).not.toBeFalsy();

    // Invoke the ActionButtons component
    if (typeof actionElement.type === 'function') {
      const actionRow = actionElement.type(actionElement.props);
      expect(actionRow.props.children).toHaveLength(3);
    }
  });

  it('renders many messages correctly via keyExtractor', () => {
    const messages = Array.from({ length: 20 }, (_, i) =>
      makeMessage({
        id: `msg-${i}`,
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `Message ${i}`,
      }),
    );

    const result = ChatView(defaultChatProps({ messages }));
    const flatList = result.props.children[0];
    expect(flatList.props.data).toHaveLength(20);

    // Verify keyExtractor produces unique keys
    const keys = messages.map((m) => flatList.props.keyExtractor(m));
    const uniqueKeys = new Set(keys);
    expect(uniqueKeys.size).toBe(20);
  });

  it('does not call onSendMessage when loading even with text', () => {
    mockInputText = 'Some message';
    const onSendMessage = vi.fn();
    const result = ChatView(defaultChatProps({ onSendMessage, isLoading: true }));
    const inputRow = result.props.children[1];
    const sendButton = inputRow.props.children[1];
    expect(sendButton.props.disabled).toBe(true);
  });
});
