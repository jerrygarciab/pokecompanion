import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';

export interface FilterRowProps {
  /** Section label text (e.g. "Type", "Gen", "Ability") */
  label: string;
  /** Whether to use desktop wrapping layout vs mobile horizontal scroll */
  isDesktop: boolean;
  /** Accessible description for the row */
  accessibilityLabel: string;
  /** Filter chip elements */
  children: React.ReactNode;
}

/**
 * A responsive filter row that renders chips in a horizontal ScrollView on mobile
 * or a wrapping flex layout on desktop. Includes a section label at the start.
 */
export function FilterRow({ label, isDesktop, accessibilityLabel, children }: FilterRowProps) {
  if (isDesktop) {
    return (
      <View
        style={styles.rowContainer}
        accessibilityRole="toolbar"
        accessibilityLabel={accessibilityLabel}
      >
        <Text style={styles.sectionLabel}>{label}</Text>
        <View style={styles.desktopChipsContainer}>{children}</View>
      </View>
    );
  }

  return (
    <View
      style={styles.rowContainer}
      accessibilityRole="toolbar"
      accessibilityLabel={accessibilityLabel}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.mobileScrollContent}
      >
        <Text style={styles.sectionLabel}>{label}</Text>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  rowContainer: {
    marginVertical: 2,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#888',
    marginRight: 6,
    alignSelf: 'center',
  },
  desktopChipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  mobileScrollContent: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
