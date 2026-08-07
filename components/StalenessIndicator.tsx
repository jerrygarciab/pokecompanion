import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

import { useUIStore } from '../stores/uiStore';

interface StalenessIndicatorProps {
  /** The timestamp (ms since epoch) when the data was last fetched */
  lastUpdated: number | null;
}

/**
 * Returns a human-readable relative time string (e.g., "2 hours ago").
 */
function getRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diffMs = now - timestamp;
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) {
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
  }
  if (diffHours > 0) {
    return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  }
  if (diffMinutes > 0) {
    return `${diffMinutes} minute${diffMinutes > 1 ? 's' : ''} ago`;
  }
  return 'just now';
}

/**
 * Small badge displayed on cached data when the device is offline.
 * Shows how stale the cached data is so users know it may be outdated.
 */
export function StalenessIndicator({ lastUpdated }: StalenessIndicatorProps) {
  const isOffline = useUIStore((state) => state.isOffline);

  if (!isOffline || lastUpdated == null) {
    return null;
  }

  return (
    <View style={styles.container} accessibilityRole="text">
      <Text style={styles.text}>Cached data • Last updated: {getRelativeTime(lastUpdated)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e5e7eb',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 12,
    color: '#6b7280',
    fontStyle: 'italic',
  },
});
