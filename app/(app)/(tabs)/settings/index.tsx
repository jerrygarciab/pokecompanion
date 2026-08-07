import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, Pressable, ActivityIndicator, ScrollView, StyleSheet } from 'react-native';

import { useAuthStore } from '../../../../stores/authStore';
import type { CompetitiveFormat } from '../../../../stores/uiStore';
import { useUIStore } from '../../../../stores/uiStore';

// --- Types ---

interface UsageData {
  date: string;
  requestCount: number;
  totalTokens: number;
  dailyLimit: number;
  remaining: number;
}

type ThemeOption = 'system' | 'light' | 'dark';

const FORMAT_OPTIONS: { value: CompetitiveFormat; label: string }[] = [
  { value: 'vgc', label: 'VGC' },
  { value: 'smogon_ou', label: 'Smogon OU' },
  { value: 'battle_stadium', label: 'Battle Stadium' },
  { value: 'casual', label: 'Casual' },
];

const THEME_OPTIONS: { value: ThemeOption; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

// --- Component ---

export default function SettingsScreen() {
  const user = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.session);
  const signOut = useAuthStore((state) => state.signOut);
  const selectedFormat = useUIStore((state) => state.selectedFormat);
  const setFormat = useUIStore((state) => state.setFormat);

  const [theme, setTheme] = useState<ThemeOption>('system');
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);

  const fetchUsage = useCallback(async () => {
    if (!session?.access_token) return;
    setUsageLoading(true);
    setUsageError(null);
    try {
      const response = await fetch(`${API_BASE}/api/ai/usage`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });
      if (!response.ok) {
        throw new Error('Failed to fetch usage');
      }
      const data: UsageData = await response.json();
      setUsage(data);
    } catch {
      setUsageError('Could not load AI usage data');
    } finally {
      setUsageLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => {
    fetchUsage();
  }, [fetchUsage]);

  const handleSignOut = useCallback(async () => {
    await signOut();
  }, [signOut]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      accessibilityRole="none"
    >
      {/* User Profile Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value} accessibilityRole="text">
            {user?.email ?? 'Not signed in'}
          </Text>
        </View>
      </View>

      {/* Default Format Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Default Format</Text>
        <View style={styles.optionGroup}>
          {FORMAT_OPTIONS.map((option) => {
            const isSelected = selectedFormat === option.value;
            return (
              <Pressable
                key={option.value}
                style={[styles.optionButton, isSelected && styles.optionButtonSelected]}
                onPress={() => setFormat(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`${option.label} format`}
              >
                <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Theme Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Theme</Text>
        <View style={styles.optionGroup}>
          {THEME_OPTIONS.map((option) => {
            const isSelected = theme === option.value;
            return (
              <Pressable
                key={option.value}
                style={[styles.optionButton, isSelected && styles.optionButtonSelected]}
                onPress={() => setTheme(option.value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`${option.label} theme`}
              >
                <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.hint}>Theme switching is a placeholder — coming soon.</Text>
      </View>

      {/* AI Usage Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Daily AI Usage</Text>
        {usageLoading ? (
          <ActivityIndicator size="small" color="#3B82F6" accessibilityLabel="Loading AI usage" />
        ) : usageError ? (
          <View style={styles.card}>
            <Text style={styles.errorText}>{usageError}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={fetchUsage}
              accessibilityRole="button"
              accessibilityLabel="Retry loading AI usage"
            >
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : usage ? (
          <View style={styles.card}>
            <View style={styles.usageRow}>
              <Text style={styles.label}>Requests today</Text>
              <Text style={styles.value}>
                {usage.requestCount} / {usage.dailyLimit}
              </Text>
            </View>
            <View style={styles.usageRow}>
              <Text style={styles.label}>Remaining</Text>
              <Text style={styles.value}>{usage.remaining}</Text>
            </View>
            <View style={styles.usageRow}>
              <Text style={styles.label}>Tokens used</Text>
              <Text style={styles.value}>{usage.totalTokens.toLocaleString()}</Text>
            </View>
            <View style={styles.progressBarBackground}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.min(100, (usage.requestCount / usage.dailyLimit) * 100)}%`,
                  },
                ]}
              />
            </View>
          </View>
        ) : null}
      </View>

      {/* Sign Out */}
      <View style={styles.section}>
        <Pressable
          style={styles.signOutButton}
          onPress={handleSignOut}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
        >
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  label: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 2,
  },
  value: {
    fontSize: 16,
    color: '#111827',
    fontWeight: '500',
  },
  optionGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  optionButtonSelected: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  optionText: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
  },
  optionTextSelected: {
    color: '#fff',
  },
  hint: {
    marginTop: 8,
    fontSize: 12,
    color: '#9ca3af',
    fontStyle: 'italic',
  },
  usageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressBarBackground: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#e5e7eb',
    marginTop: 8,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#3B82F6',
  },
  errorText: {
    fontSize: 14,
    color: '#DC2626',
    marginBottom: 8,
  },
  retryButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#3B82F6',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
  },
  retryText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  signOutButton: {
    backgroundColor: '#DC2626',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  signOutText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
