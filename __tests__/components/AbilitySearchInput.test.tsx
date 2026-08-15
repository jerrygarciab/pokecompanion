import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock react-native
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  FlatList: 'FlatList',
  Pressable: 'Pressable',
  Platform: { OS: 'web' },
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
    hairlineWidth: 0.5,
  },
}));

// Track state to control component behavior in tests
let mockQuery = '';
let mockSetQuery = vi.fn();
let mockDebouncedQuery = '';
let mockSetDebouncedQuery = vi.fn();
let mockIsDropdownVisible = false;
let mockSetIsDropdownVisible = vi.fn();
const mockFocus = vi.fn();

// Mock useQuery to return controlled abilities list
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

// We need to mock React hooks to control state
let useStateCallIndex = 0;
let useEffectCallbacks: Array<() => void | (() => void)> = [];
let useEffectCleanups: Array<(() => void) | undefined> = [];

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
    useState: (initial: unknown) => {
      const idx = useStateCallIndex++;
      // Order: query (string ''), debouncedQuery (string ''), isDropdownVisible (boolean false)
      if (idx === 0) return [mockQuery, mockSetQuery];
      if (idx === 1) return [mockDebouncedQuery, mockSetDebouncedQuery];
      if (idx === 2) return [mockIsDropdownVisible, mockSetIsDropdownVisible];
      return [initial, vi.fn()];
    },
    useEffect: (callback: () => void | (() => void)) => {
      useEffectCallbacks.push(callback);
    },
    useRef: () => ({ current: { focus: mockFocus } }),
    useCallback: (fn: Function) => fn,
  };
});

import React from 'react';

import {
  AbilitySearchInput,
  filterAbilities,
} from '../../components/AbilitySearchInput';

describe('AbilitySearchInput', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    useStateCallIndex = 0;
    useEffectCallbacks = [];
    useEffectCleanups = [];
    mockQuery = '';
    mockDebouncedQuery = '';
    mockIsDropdownVisible = false;
    mockSetQuery = vi.fn();
    mockSetDebouncedQuery = vi.fn();
    mockSetIsDropdownVisible = vi.fn();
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

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('filterAbilities (pure function)', () => {
    it('returns empty array when query is less than 2 characters', () => {
      expect(filterAbilities(mockAbilities, '')).toEqual([]);
      expect(filterAbilities(mockAbilities, 'a')).toEqual([]);
    });

    it('filters abilities case-insensitively with 2+ characters', () => {
      const results = filterAbilities(mockAbilities, 'in');
      expect(results).toContain('intimidate');
      results.forEach((r) => {
        expect(r.toLowerCase()).toContain('in');
      });
    });

    it('matches regardless of case', () => {
      const results = filterAbilities(mockAbilities, 'IN');
      expect(results).toContain('intimidate');
    });

    it('returns at most 10 results', () => {
      // Generate a list with many matching abilities
      const manyAbilities = Array.from(
        { length: 20 },
        (_, i) => `ability-test-${i}`,
      );
      const results = filterAbilities(manyAbilities, 'test');
      expect(results.length).toBeLessThanOrEqual(10);
    });

    it('returns all matches when fewer than 10 exist', () => {
      const results = filterAbilities(mockAbilities, 'int');
      expect(results).toEqual(['intimidate']);
    });

    it('returns empty array when no abilities match', () => {
      const results = filterAbilities(mockAbilities, 'xyz');
      expect(results).toEqual([]);
    });
  });

  describe('debounce behavior', () => {
    it('sets up a debounce effect when query has 2+ characters', () => {
      mockQuery = 'in';
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      AbilitySearchInput({ onSelectAbility });

      // The useEffect for debounce should have been registered
      expect(useEffectCallbacks.length).toBeGreaterThan(0);
    });

    it('debounce effect with short query resets debounced state and hides dropdown', () => {
      mockQuery = 'a'; // Less than 2 chars
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      AbilitySearchInput({ onSelectAbility });

      // Execute the debounce useEffect (first one registered)
      const debounceEffect = useEffectCallbacks[0];
      debounceEffect();

      expect(mockSetDebouncedQuery).toHaveBeenCalledWith('');
      expect(mockSetIsDropdownVisible).toHaveBeenCalledWith(false);
    });

    it('debounce effect with 2+ char query sets a timeout to update debouncedQuery', () => {
      mockQuery = 'int';
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      AbilitySearchInput({ onSelectAbility });

      // Execute the debounce useEffect
      const debounceEffect = useEffectCallbacks[0];
      const cleanup = debounceEffect();

      // Before timeout fires, debounced state should not change yet
      // (setTimeout was called but not yet resolved)
      // Advance timers by 300ms to trigger the debounce
      vi.advanceTimersByTime(300);

      expect(mockSetDebouncedQuery).toHaveBeenCalledWith('int');
      expect(mockSetIsDropdownVisible).toHaveBeenCalledWith(true);

      // Cleanup should be a function that clears timeout
      expect(typeof cleanup).toBe('function');
    });

    it('debounce cleanup clears the timeout', () => {
      mockQuery = 'lev';
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      AbilitySearchInput({ onSelectAbility });

      // Execute the debounce useEffect and get its cleanup
      const debounceEffect = useEffectCallbacks[0];
      const cleanup = debounceEffect() as () => void;

      // Call cleanup before timeout fires
      cleanup();

      // Advance timers — should NOT trigger setState since cleanup cleared it
      vi.advanceTimersByTime(300);

      expect(mockSetDebouncedQuery).not.toHaveBeenCalled();
      expect(mockSetIsDropdownVisible).not.toHaveBeenCalled();
    });
  });

  describe('dropdown dismiss on Escape', () => {
    it('renders AutocompleteDropdown with onDismiss callback', () => {
      mockQuery = 'int';
      mockDebouncedQuery = 'int';
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      // Find AutocompleteDropdown in the rendered tree
      const children = result.props.children;
      // children structure: [TextInput, Text (live region) or null, AutocompleteDropdown]
      const dropdown = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              typeof child.type === 'function' &&
              child.type.name === 'AutocompleteDropdown',
          )
        : null;

      expect(dropdown).not.toBeNull();
      expect(dropdown.props.onDismiss).toBeDefined();
      expect(typeof dropdown.props.onDismiss).toBe('function');
    });

    it('handleDismiss sets dropdown to not visible', () => {
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      // Find the AutocompleteDropdown and call onDismiss
      const children = result.props.children;
      const dropdown = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              typeof child.type === 'function' &&
              child.type.name === 'AutocompleteDropdown',
          )
        : null;

      dropdown.props.onDismiss();
      expect(mockSetIsDropdownVisible).toHaveBeenCalledWith(false);
    });
  });

  describe('focus returns after selection', () => {
    it('handleSelect clears query, hides dropdown, calls onSelectAbility, and refocuses', () => {
      mockQuery = 'int';
      mockDebouncedQuery = 'int';
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      // Find the AutocompleteDropdown and call onSelect
      const children = result.props.children;
      const dropdown = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              typeof child.type === 'function' &&
              child.type.name === 'AutocompleteDropdown',
          )
        : null;

      expect(dropdown).not.toBeNull();

      // Simulate selecting an ability
      dropdown.props.onSelect('intimidate');

      // Verify onSelectAbility was called
      expect(onSelectAbility).toHaveBeenCalledWith('intimidate');

      // Verify state was reset
      expect(mockSetQuery).toHaveBeenCalledWith('');
      expect(mockSetDebouncedQuery).toHaveBeenCalledWith('');
      expect(mockSetIsDropdownVisible).toHaveBeenCalledWith(false);

      // Verify focus is restored (via setTimeout)
      vi.advanceTimersByTime(0);
      expect(mockFocus).toHaveBeenCalled();
    });
  });

  describe('rendering and accessibility', () => {
    it('renders TextInput with correct placeholder', () => {
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const textInput = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child && typeof child === 'object' && child.type === 'TextInput',
          )
        : null;

      expect(textInput).not.toBeNull();
      expect(textInput.props.placeholder).toBe('Search abilities...');
    });

    it('renders TextInput with accessibilityLabel "Search abilities"', () => {
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const textInput = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child && typeof child === 'object' && child.type === 'TextInput',
          )
        : null;

      expect(textInput.props.accessibilityLabel).toBe('Search abilities');
    });

    it('renders TextInput with accessibilityRole "search"', () => {
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const textInput = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child && typeof child === 'object' && child.type === 'TextInput',
          )
        : null;

      expect(textInput.props.accessibilityRole).toBe('search');
    });

    it('renders live region text with result count when dropdown is visible', () => {
      mockDebouncedQuery = 'int';
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      // Find the Text element with accessibilityLiveRegion
      const liveRegion = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              child.type === 'Text' &&
              child.props.accessibilityLiveRegion === 'polite',
          )
        : null;

      expect(liveRegion).not.toBeNull();
      // children is [count, ' suggestions available'] from JSX interpolation
      const childrenArr = liveRegion.props.children;
      expect(Array.isArray(childrenArr)).toBe(true);
      expect(childrenArr[1]).toBe(' suggestions available');
    });

    it('does not render live region text when dropdown is hidden', () => {
      mockIsDropdownVisible = false;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const liveRegion = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              child.type === 'Text' &&
              child.props?.accessibilityLiveRegion === 'polite',
          )
        : null;

      expect(liveRegion).toBeFalsy();
    });
  });

  describe('dropdown results', () => {
    it('passes filtered results to AutocompleteDropdown', () => {
      mockDebouncedQuery = 'int';
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const dropdown = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              typeof child.type === 'function' &&
              child.type.name === 'AutocompleteDropdown',
          )
        : null;

      expect(dropdown.props.results).toEqual(['intimidate']);
    });

    it('passes max 10 results when many abilities match', () => {
      // Override mock abilities with many matching ones
      mockAbilities = Array.from({ length: 20 }, (_, i) => `ability-match-${i}`);
      mockDebouncedQuery = 'match';
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const dropdown = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              typeof child.type === 'function' &&
              child.type.name === 'AutocompleteDropdown',
          )
        : null;

      expect(dropdown.props.results.length).toBeLessThanOrEqual(10);
    });

    it('passes empty results when no abilities match the query', () => {
      mockDebouncedQuery = 'xyz123';
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const dropdown = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              typeof child.type === 'function' &&
              child.type.name === 'AutocompleteDropdown',
          )
        : null;

      expect(dropdown.props.results).toEqual([]);
    });

    it('passes noResultsMessage to AutocompleteDropdown', () => {
      mockDebouncedQuery = 'xyz';
      mockIsDropdownVisible = true;
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const dropdown = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child &&
              typeof child === 'object' &&
              typeof child.type === 'function' &&
              child.type.name === 'AutocompleteDropdown',
          )
        : null;

      expect(dropdown.props.noResultsMessage).toBe('No abilities found');
    });
  });

  describe('text input change', () => {
    it('onChangeText updates query state', () => {
      useStateCallIndex = 0;

      const onSelectAbility = vi.fn();
      const result = AbilitySearchInput({ onSelectAbility });

      const children = result.props.children;
      const textInput = Array.isArray(children)
        ? children.find(
            (child: any) =>
              child && typeof child === 'object' && child.type === 'TextInput',
          )
        : null;

      textInput.props.onChangeText('lev');
      expect(mockSetQuery).toHaveBeenCalledWith('lev');
    });
  });
});
