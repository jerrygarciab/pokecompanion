import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

/**
 * Message shown in place of AI chat features (Team Builder, Battle Assistant)
 * when the device is offline.
 */
export function AIDisabledMessage() {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <Text style={styles.icon}>⚡</Text>
      <Text style={styles.message}>
        AI features require an internet connection. Please reconnect to use Team Builder and Battle
        Assistant.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    backgroundColor: '#fef9c3',
  },
  icon: {
    fontSize: 32,
    marginBottom: 12,
  },
  message: {
    fontSize: 16,
    color: '#713f12',
    textAlign: 'center',
    lineHeight: 24,
  },
});
