import React, { useEffect, useCallback } from 'react';
import { View, Text, FlatList, Pressable, StyleSheet, Platform } from 'react-native';

export interface AutocompleteDropdownProps {
  /** Filtered results to display (max 10 shown) */
  results: string[];
  /** Whether the dropdown is visible */
  visible: boolean;
  /** Called when a result item is selected */
  onSelect: (value: string) => void;
  /** Called when the dropdown should be dismissed (outside tap or Escape) */
  onDismiss: () => void;
  /** Message shown when results is empty and visible is true */
  noResultsMessage?: string;
}

/**
 * Absolutely-positioned autocomplete dropdown that renders below its parent container.
 * Shows a FlatList of selectable ability names with accessible labels.
 * Dismisses on outside tap (backdrop press) or Escape key.
 */
export function AutocompleteDropdown({
  results,
  visible,
  onSelect,
  onDismiss,
  noResultsMessage = 'No abilities found',
}: AutocompleteDropdownProps) {
  // Handle Escape key press to dismiss on web
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [visible, onDismiss]);

  if (!visible) {
    return null;
  }

  const displayedResults = results.slice(0, 10);

  const renderItem = useCallback(
    ({ item }: { item: string }) => (
      <Pressable
        onPress={() => onSelect(item)}
        style={styles.item}
        accessibilityRole="button"
        accessibilityLabel={`Select ability: ${item}`}
      >
        <Text style={styles.itemText}>{item}</Text>
      </Pressable>
    ),
    [onSelect],
  );

  return (
    <View style={styles.wrapper}>
      {/* Backdrop to capture outside taps */}
      <Pressable
        style={styles.backdrop}
        onPress={onDismiss}
        accessibilityRole="none"
      />
      <View style={styles.dropdown}>
        {displayedResults.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>{noResultsMessage}</Text>
          </View>
        ) : (
          <FlatList
            data={displayedResults}
            keyExtractor={(item) => item}
            renderItem={renderItem}
            keyboardShouldPersistTaps="handled"
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: '100%' as unknown as number,
    left: 0,
    right: 0,
    zIndex: 1000,
  },
  backdrop: {
    position: 'absolute',
    top: -500,
    left: -500,
    right: -500,
    bottom: -500,
    zIndex: -1,
  },
  dropdown: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    marginTop: 4,
    maxHeight: 300,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 1000,
  },
  item: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },
  itemText: {
    fontSize: 14,
    color: '#333',
  },
  emptyContainer: {
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  emptyText: {
    fontSize: 13,
    color: '#888',
    fontStyle: 'italic',
  },
});
