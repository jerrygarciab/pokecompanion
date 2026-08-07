import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';

import { OfflineBanner } from '@/components/OfflineBanner';
import { useAuthStore } from '@/stores/authStore';

export default function AppLayout() {
  const router = useRouter();
  const { session, user, isLoading, isSessionExpired, signOut } = useAuthStore();

  useEffect(() => {
    // Skip check while hydrating persisted state
    if (isLoading) return;

    // Redirect to sign-in if no session or user
    if (!session || !user) {
      router.replace('/(auth)/sign-in');
      return;
    }

    // Handle session expiry: clear state and redirect
    if (isSessionExpired()) {
      signOut().then(() => {
        router.replace('/(auth)/sign-in');
      });
    }
  }, [session, user, isLoading]);

  // Show loading screen while checking auth state
  if (isLoading || !session || !user) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#e63946" />
      </View>
    );
  }

  return (
    <View style={styles.appContainer}>
      <OfflineBanner />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
});
