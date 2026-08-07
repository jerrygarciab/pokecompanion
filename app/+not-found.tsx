import { Stack, useRouter } from 'expo-router';
import { View, Text, Pressable, StyleSheet } from 'react-native';

export default function NotFoundScreen() {
  const router = useRouter();

  return (
    <>
      <Stack.Screen options={{ title: 'Not Found' }} />
      <View style={styles.container} accessible accessibilityLabel="Page not found">
        <Text style={styles.errorCode} accessibilityLabel="Error 404">
          404
        </Text>
        <Text style={styles.title} accessibilityRole="header">
          Page Not Found
        </Text>
        <Text style={styles.description}>The page you're looking for doesn't exist.</Text>
        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          onPress={() => router.replace('/')}
          accessibilityRole="button"
          accessibilityLabel="Go Home"
        >
          <Text style={styles.buttonText}>Go Home</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#ffffff',
  },
  errorCode: {
    fontSize: 72,
    fontWeight: '700',
    color: '#e63946',
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    color: '#1d3557',
    marginBottom: 8,
  },
  description: {
    fontSize: 16,
    color: '#6c757d',
    textAlign: 'center',
    marginBottom: 32,
  },
  button: {
    backgroundColor: '#e63946',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    minWidth: 120,
    alignItems: 'center',
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});
