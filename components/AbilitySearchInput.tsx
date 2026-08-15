import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, TextInput, Text, StyleSheet, Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { API_BASE } from '../lib/apiConfig';
import { AutocompleteDropdown } from './AutocompleteDropdown';

export interface AbilitySearchInputProps {
  /** Called when the user selects an ability from the dropdown */
  onSelectAbility: (ability: string) => void;
}

/**
 * Filters abilities by case-insensitive substring match, requiring a 2+ character query and returning at most 10 results.
 *
 * @param abilities - The full list of ability name strings to search through
 * @param query - The search query string; must be at least 2 characters to produce results
 * @returns An array of up to 10 ability names that contain the query as a case-insensitive substring
 *
 * @example
 * ```typescript
 * const results = filterAbilities(['intimidate', 'levitate', 'sturdy'], 'int');
 * // returns ['intimidate']
 * ```
 */
export function filterAbilities(abilities: string[], query: string): string[] {
  if (query.length < 2) return [];
  const normalizedQuery = query.toLowerCase();
  const matches = abilities.filter((name) =>
    name.toLowerCase().includes(normalizedQuery),
  );
  return matches.slice(0, 10);
}

async function fetchAbilities(): Promise<string[]> {
  const response = await fetch(`${API_BASE}/api/pokemon/abilities`);
  if (!response.ok) {
    throw new Error(`Failed to fetch abilities: ${response.status}`);
  }
  const data = await response.json();
  return data.abilities;
}

/**
 * Ability search input with autocomplete dropdown.
 * Fetches the full ability list once via TanStack Query and filters client-side.
 * Debounces input by 300ms, shows max 10 results in a dropdown.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 7.4, 7.5, 7.6
 */
export function AbilitySearchInput({ onSelectAbility }: AbilitySearchInputProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isDropdownVisible, setIsDropdownVisible] = useState(false);
  const inputRef = useRef<TextInput>(null);

  // Fetch ability list once with TanStack Query (staleTime: Infinity)
  const { data: abilities = [] } = useQuery<string[]>({
    queryKey: ['abilities'],
    queryFn: fetchAbilities,
    staleTime: Infinity,
  });

  // Debounce the query by 300ms
  useEffect(() => {
    if (query.length < 2) {
      setDebouncedQuery('');
      setIsDropdownVisible(false);
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setIsDropdownVisible(true);
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  // Filter abilities client-side based on debounced query
  const filteredResults = filterAbilities(abilities, debouncedQuery);

  const handleSelect = useCallback(
    (ability: string) => {
      onSelectAbility(ability);
      setQuery('');
      setDebouncedQuery('');
      setIsDropdownVisible(false);
      // Move focus back to input after selection
      setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    },
    [onSelectAbility],
  );

  const handleDismiss = useCallback(() => {
    setIsDropdownVisible(false);
  }, []);

  const handleChangeText = useCallback((text: string) => {
    setQuery(text);
  }, []);

  return (
    <View style={styles.container}>
      <TextInput
        ref={inputRef}
        style={styles.input}
        value={query}
        onChangeText={handleChangeText}
        placeholder="Search abilities..."
        placeholderTextColor="#999"
        accessibilityLabel="Search abilities"
        accessibilityRole="search"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {/* Live region for announcing result count to assistive technology */}
      {isDropdownVisible && (
        <Text
          style={styles.srOnly}
          accessibilityLiveRegion="polite"
          {...(Platform.OS === 'web' ? { 'aria-live': 'polite' } : {})}
        >
          {filteredResults.length} suggestions available
        </Text>
      )}
      <AutocompleteDropdown
        results={filteredResults}
        visible={isDropdownVisible}
        onSelect={handleSelect}
        onDismiss={handleDismiss}
        noResultsMessage="No abilities found"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    minWidth: 160,
  },
  input: {
    height: 32,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 16,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    fontSize: 12,
    color: '#333',
  },
  srOnly: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
});
