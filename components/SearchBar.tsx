import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, TextInput, StyleSheet, Pressable, Text } from 'react-native';

interface SearchBarProps {
  /** Called with debounced query value */
  onSearch: (query: string) => void;
  /** Placeholder text for the input */
  placeholder?: string;
  /** Debounce delay in ms (default 300) */
  debounceMs?: number;
}

/**
 * SearchBar with 300ms debounce for filtering Pokémon by name.
 * Fires onSearch after the user stops typing for debounceMs.
 */
export function SearchBar({
  onSearch,
  placeholder = 'Search Pokémon...',
  debounceMs = 300,
}: SearchBarProps) {
  const [text, setText] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleChange = useCallback(
    (value: string) => {
      setText(value);

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }

      timerRef.current = setTimeout(() => {
        onSearch(value.trim());
      }, debounceMs);
    },
    [onSearch, debounceMs],
  );

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleClear = useCallback(() => {
    setText('');
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    onSearch('');
  }, [onSearch]);

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={handleChange}
        placeholder={placeholder}
        placeholderTextColor="#999"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search Pokémon"
        accessibilityRole="search"
      />
      {text.length > 0 && (
        <Pressable
          onPress={handleClear}
          style={styles.clearButton}
          accessibilityLabel="Clear search"
          accessibilityRole="button"
        >
          <Text style={styles.clearText}>✕</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    marginHorizontal: 16,
    marginVertical: 8,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    height: 40,
    fontSize: 16,
    color: '#333',
  },
  clearButton: {
    padding: 4,
  },
  clearText: {
    fontSize: 16,
    color: '#999',
  },
});
