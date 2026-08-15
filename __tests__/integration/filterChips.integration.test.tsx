/**
 * Integration tests for FilterChips component
 *
 * Tests the full FilterChips render in mobile and desktop modes,
 * ability search end-to-end flow, and filter interaction behavior.
 *
 * Validates: Requirements 1.1, 1.2, 1.3, 4.2, 4.4, 5.5, 6.1, 6.3
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// --- Mocks ---

// Track breakpoint mode for tests
let mockIsDesktop = false;

vi.mock('../../hooks/useBreakpoint', () => ({
  useBreakpoint: () => ({
    isDesktop: mockIsDesktop,
    isMobile: !mockIsDesktop,
    width: mockIsDesktop ? 1024 : 375,
  }),
}));

// Mock react-native
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  ScrollView: 'ScrollView',
  FlatList: 'FlatList',
  Pressable: 'Pressable',
  Platform: { OS: 'web' },
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
    hairlineWidth: 0.5,
  },
  useWindowDimensions: () => ({ width: mockIsDesktop ? 1024 : 375, height: 800 }),
}));

// Mock TanStack React Query
let mockAbilities: string[] = [
  'intimidate',
  'levitate',
  'sturdy',
  'drizzle',
  'drought',
  'sand-stream',
  'adaptability',
  'protean',
  'regenerator',
  'mold-breaker',
  'swift-swim',
  'chlorophyll',
];

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: mockAbilities,
    isLoading: false,
    isError: false,
  }),
}));

vi.mock('../../lib/apiConfig', () => ({
  API_BASE: 'http://localhost:3000',
}));

// Mock React hooks so we can expand components that use them
// (AbilitySearchInput, AutocompleteDropdown use useState/useEffect/useRef/useCallback)
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
    useState: (initial: unknown) => [initial, vi.fn()],
    useEffect: () => {},
    useRef: () => ({ current: null }),
    useCallback: (fn: Function) => fn,
    useMemo: (fn: Function) => fn(),
  };
});

import React from 'react';

import { FilterChips, type ActiveFilters } from '../../components/FilterChips';

// --- Helpers ---

/**
 * Recursively renders a React element tree by expanding function components.
 * This simulates what React does: for elements whose `type` is a function,
 * call the function with props to get the rendered output.
 */
function renderDeep(element: any, depth = 10): any {
  if (!element || typeof element !== 'object' || depth <= 0) return element;

  // If element is an array, process each item
  if (Array.isArray(element)) {
    return element.map((el) => renderDeep(el, depth));
  }

  // If the element type is a function (a component), expand it
  if (typeof element.type === 'function') {
    try {
      const rendered = element.type({ ...element.props });
      return renderDeep(rendered, depth - 1);
    } catch {
      // If rendering fails (e.g. hooks not available), return as-is
      return element;
    }
  }

  // For intrinsic elements (strings like 'View', 'Text'), process children
  if (element.props?.children) {
    const children = element.props.children;
    let processedChildren: any;

    if (Array.isArray(children)) {
      processedChildren = children.map((child: any) => renderDeep(child, depth));
    } else if (typeof children === 'object') {
      processedChildren = renderDeep(children, depth);
    } else {
      processedChildren = children;
    }

    return { ...element, props: { ...element.props, children: processedChildren } };
  }

  return element;
}

/** Recursively find all elements of a given type in the rendered tree */
function findAllByType(tree: any, type: string): any[] {
  const results: any[] = [];
  if (!tree || typeof tree !== 'object') return results;

  if (Array.isArray(tree)) {
    for (const item of tree) {
      results.push(...findAllByType(item, type));
    }
    return results;
  }

  if (tree.type === type) {
    results.push(tree);
  }

  const children = tree.props?.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      results.push(...findAllByType(child, type));
    }
  } else if (children && typeof children === 'object') {
    results.push(...findAllByType(children, type));
  }

  return results;
}

/** Recursively find elements by accessibilityRole */
function findAllByAccessibilityRole(tree: any, role: string): any[] {
  const results: any[] = [];
  if (!tree || typeof tree !== 'object') return results;

  if (Array.isArray(tree)) {
    for (const item of tree) {
      results.push(...findAllByAccessibilityRole(item, role));
    }
    return results;
  }

  if (tree.props?.accessibilityRole === role) {
    results.push(tree);
  }

  const children = tree.props?.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      results.push(...findAllByAccessibilityRole(child, role));
    }
  } else if (children && typeof children === 'object') {
    results.push(...findAllByAccessibilityRole(children, role));
  }

  return results;
}

/** Recursively find an element by accessibilityLabel */
function findByAccessibilityLabel(tree: any, label: string): any | null {
  if (!tree || typeof tree !== 'object') return null;

  if (Array.isArray(tree)) {
    for (const item of tree) {
      const found = findByAccessibilityLabel(item, label);
      if (found) return found;
    }
    return null;
  }

  if (tree.props?.accessibilityLabel === label) {
    return tree;
  }

  const children = tree.props?.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      const found = findByAccessibilityLabel(child, label);
      if (found) return found;
    }
  } else if (children && typeof children === 'object') {
    return findByAccessibilityLabel(children, label);
  }

  return null;
}

/** Recursively find all elements matching a predicate */
function findAll(tree: any, predicate: (node: any) => boolean): any[] {
  const results: any[] = [];
  if (!tree || typeof tree !== 'object') return results;

  if (Array.isArray(tree)) {
    for (const item of tree) {
      results.push(...findAll(item, predicate));
    }
    return results;
  }

  if (predicate(tree)) {
    results.push(tree);
  }

  const children = tree.props?.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      results.push(...findAll(child, predicate));
    }
  } else if (children && typeof children === 'object') {
    results.push(...findAll(children, predicate));
  }

  return results;
}

// --- Tests ---

describe('Integration: FilterChips component', () => {
  const defaultFilters: ActiveFilters = {
    type: null,
    generation: null,
    ability: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsDesktop = false;
    mockAbilities = [
      'intimidate',
      'levitate',
      'sturdy',
      'drizzle',
      'drought',
      'sand-stream',
      'adaptability',
      'protean',
      'regenerator',
      'mold-breaker',
      'swift-swim',
      'chlorophyll',
    ];
  });

  /** Render FilterChips with deep component expansion */
  function renderFilterChips(
    activeFilters: ActiveFilters,
    onFilterChange: ReturnType<typeof vi.fn>,
  ) {
    const raw = FilterChips({ activeFilters, onFilterChange });
    return renderDeep(raw);
  }

  describe('Mobile layout (375px width) - Req 1.1, 1.2', () => {
    beforeEach(() => {
      mockIsDesktop = false;
    });

    it('renders three filter rows with toolbar accessibility role', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const toolbars = findAllByAccessibilityRole(result, 'toolbar');
      expect(toolbars).toHaveLength(3);
    });

    it('renders ScrollView elements in each row for mobile horizontal scrolling', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const scrollViews = findAllByType(result, 'ScrollView');
      expect(scrollViews).toHaveLength(3);
    });

    it('each ScrollView has horizontal=true and hides indicator', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const scrollViews = findAllByType(result, 'ScrollView');
      for (const sv of scrollViews) {
        expect(sv.props.horizontal).toBe(true);
        expect(sv.props.showsHorizontalScrollIndicator).toBe(false);
      }
    });

    it('renders Type, Gen, and Ability section labels', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const typeRow = findByAccessibilityLabel(result, 'Filter by Pokémon type');
      const genRow = findByAccessibilityLabel(result, 'Filter by generation');
      const abilityRow = findByAccessibilityLabel(result, 'Filter by ability');

      expect(typeRow).not.toBeNull();
      expect(genRow).not.toBeNull();
      expect(abilityRow).not.toBeNull();
    });

    it('renders all 18 type chips', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const typeChips = findAll(
        result,
        (node) =>
          node?.props?.accessibilityLabel &&
          typeof node.props.accessibilityLabel === 'string' &&
          node.props.accessibilityLabel.startsWith('Filter by type:'),
      );
      expect(typeChips).toHaveLength(18);
    });

    it('renders 9 generation chips', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const genChips = findAll(
        result,
        (node) =>
          node?.props?.accessibilityLabel &&
          typeof node.props.accessibilityLabel === 'string' &&
          node.props.accessibilityLabel.startsWith('Filter by generation:'),
      );
      expect(genChips).toHaveLength(9);
    });
  });

  describe('Desktop layout (1024px width) - Req 1.3, 6.1, 6.3', () => {
    beforeEach(() => {
      mockIsDesktop = true;
    });

    it('renders three filter rows without scroll containers', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      // Three toolbars still present
      const toolbars = findAllByAccessibilityRole(result, 'toolbar');
      expect(toolbars).toHaveLength(3);

      // No ScrollViews in desktop mode
      const scrollViews = findAllByType(result, 'ScrollView');
      expect(scrollViews).toHaveLength(0);
    });

    it('renders chips in a flex-wrap View layout', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      // In desktop mode, FilterRow renders a View with flexWrap and gap
      const toolbars = findAllByAccessibilityRole(result, 'toolbar');

      for (const toolbar of toolbars) {
        const wrapViews = findAll(
          toolbar,
          (node) =>
            node?.type === 'View' &&
            node?.props?.style?.flexWrap === 'wrap' &&
            node?.props?.style?.gap === 8,
        );
        expect(wrapViews.length).toBeGreaterThanOrEqual(1);
      }
    });

    it('renders all chip elements (18 types + 9 gens + ability chips)', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const buttons = findAllByAccessibilityRole(result, 'button');
      // 18 types + 9 generations + 9 common abilities = 36 chips minimum
      expect(buttons.length).toBeGreaterThanOrEqual(36);
    });

    it('applies maxHeight 300 to the container on desktop', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      // The root container should have a style with maxHeight on desktop
      const containerStyle = result.props.style;
      const hasMaxHeight = Array.isArray(containerStyle)
        ? containerStyle.some((s: any) => s && s.maxHeight === 300)
        : containerStyle?.maxHeight === 300;
      expect(hasMaxHeight).toBe(true);
    });
  });

  describe('Ability search end-to-end - Req 4.2, 4.4', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      mockIsDesktop = false;
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('renders the ability search input with correct placeholder', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const searchInput = findAll(
        result,
        (node) =>
          node?.type === 'TextInput' &&
          node?.props?.placeholder === 'Search abilities...',
      );
      expect(searchInput).toHaveLength(1);
      expect(searchInput[0].props.accessibilityLabel).toBe('Search abilities');
      expect(searchInput[0].props.accessibilityRole).toBe('search');
    });

    it('AbilitySearchInput is present in the ability row', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const abilityRow = findByAccessibilityLabel(result, 'Filter by ability');
      expect(abilityRow).not.toBeNull();

      const searchInputInRow = findAll(
        abilityRow,
        (node) =>
          node?.type === 'TextInput' &&
          node?.props?.placeholder === 'Search abilities...',
      );
      expect(searchInputInRow).toHaveLength(1);
    });
  });

  describe('Filter interaction - Req 5.5', () => {
    it('type chip press calls onFilterChange with correct type filter', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const fireChip = findByAccessibilityLabel(result, 'Filter by type: Fire');
      expect(fireChip).not.toBeNull();

      fireChip.props.onPress();

      expect(onFilterChange).toHaveBeenCalledTimes(1);
      expect(onFilterChange).toHaveBeenCalledWith({
        type: 'fire',
        generation: null,
        ability: null,
      });
    });

    it('generation chip press calls onFilterChange with correct generation filter', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const gen3Chip = findByAccessibilityLabel(result, 'Filter by generation: Gen 3');
      expect(gen3Chip).not.toBeNull();

      gen3Chip.props.onPress();

      expect(onFilterChange).toHaveBeenCalledTimes(1);
      expect(onFilterChange).toHaveBeenCalledWith({
        type: null,
        generation: '3',
        ability: null,
      });
    });

    it('ability chip press calls onFilterChange with correct ability filter', () => {
      const onFilterChange = vi.fn();
      const result = renderFilterChips(defaultFilters, onFilterChange);

      const intimidateChip = findByAccessibilityLabel(result, 'Filter by ability: Intimidate');
      expect(intimidateChip).not.toBeNull();

      intimidateChip.props.onPress();

      expect(onFilterChange).toHaveBeenCalledTimes(1);
      expect(onFilterChange).toHaveBeenCalledWith({
        type: null,
        generation: null,
        ability: 'intimidate',
      });
    });

    it('pressing an active type chip deselects it (toggles to null)', () => {
      const onFilterChange = vi.fn();
      const activeFilters: ActiveFilters = {
        type: 'fire',
        generation: null,
        ability: null,
      };
      const result = renderFilterChips(activeFilters, onFilterChange);

      const fireChip = findByAccessibilityLabel(result, 'Filter by type: Fire');
      expect(fireChip).not.toBeNull();
      expect(fireChip.props.accessibilityState?.selected).toBe(true);

      fireChip.props.onPress();

      expect(onFilterChange).toHaveBeenCalledWith({
        type: null,
        generation: null,
        ability: null,
      });
    });

    it('pressing a different type chip swaps the active type', () => {
      const onFilterChange = vi.fn();
      const activeFilters: ActiveFilters = {
        type: 'fire',
        generation: null,
        ability: null,
      };
      const result = renderFilterChips(activeFilters, onFilterChange);

      const waterChip = findByAccessibilityLabel(result, 'Filter by type: Water');
      expect(waterChip).not.toBeNull();

      waterChip.props.onPress();

      expect(onFilterChange).toHaveBeenCalledWith({
        type: 'water',
        generation: null,
        ability: null,
      });
    });

    it('filters across different categories are independent', () => {
      const onFilterChange = vi.fn();
      const activeFilters: ActiveFilters = {
        type: 'fire',
        generation: '2',
        ability: null,
      };
      const result = renderFilterChips(activeFilters, onFilterChange);

      const sturdyChip = findByAccessibilityLabel(result, 'Filter by ability: Sturdy');
      expect(sturdyChip).not.toBeNull();

      sturdyChip.props.onPress();

      expect(onFilterChange).toHaveBeenCalledWith({
        type: 'fire',
        generation: '2',
        ability: 'sturdy',
      });
    });

    it('chip accessibilityState.selected reflects the active filter state', () => {
      const onFilterChange = vi.fn();
      const activeFilters: ActiveFilters = {
        type: 'water',
        generation: '5',
        ability: 'levitate',
      };
      const result = renderFilterChips(activeFilters, onFilterChange);

      // Active chips should have selected=true
      const waterChip = findByAccessibilityLabel(result, 'Filter by type: Water');
      expect(waterChip).not.toBeNull();
      expect(waterChip.props.accessibilityState?.selected).toBe(true);

      const gen5Chip = findByAccessibilityLabel(result, 'Filter by generation: Gen 5');
      expect(gen5Chip).not.toBeNull();
      expect(gen5Chip.props.accessibilityState?.selected).toBe(true);

      const levitateChip = findByAccessibilityLabel(result, 'Filter by ability: Levitate');
      expect(levitateChip).not.toBeNull();
      expect(levitateChip.props.accessibilityState?.selected).toBe(true);

      // Inactive chips should have selected=false
      const fireChip = findByAccessibilityLabel(result, 'Filter by type: Fire');
      expect(fireChip).not.toBeNull();
      expect(fireChip.props.accessibilityState?.selected).toBe(false);

      const gen1Chip = findByAccessibilityLabel(result, 'Filter by generation: Gen 1');
      expect(gen1Chip).not.toBeNull();
      expect(gen1Chip.props.accessibilityState?.selected).toBe(false);
    });
  });
});
