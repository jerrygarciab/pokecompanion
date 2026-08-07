import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

import { useUIStore } from '../stores/uiStore';

/**
 * Persistent banner displayed at the top of all screens when the device is offline.
 * Uses role="alert" for accessibility so screen readers announce the change.
 */
export function OfflineBanner() {
  const isOffline = useUIStore((state) => state.isOffline);

  if (!isOffline) {
    return null;
  }

  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Text style={styles.text}>You are offline. Some features may be limited.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#f59e0b',
    paddingVertical: 8,
    paddingHorizontal: 16,
    width: '100%',
    alignItems: 'center',
  },
  text: {
    color: '#78350f',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
