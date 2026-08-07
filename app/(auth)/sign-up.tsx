import { useRouter } from 'expo-router';
import { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';

import { useAuthStore } from '@/stores/authStore';

interface PasswordStrength {
  score: number; // 0-4
  label: string;
  color: string;
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasDigit: boolean;
  };
}

function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks = {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasDigit: /\d/.test(password),
  };

  const score = Object.values(checks).filter(Boolean).length;

  const labels: Record<number, { label: string; color: string }> = {
    0: { label: 'Very Weak', color: '#dc2626' },
    1: { label: 'Weak', color: '#ea580c' },
    2: { label: 'Fair', color: '#ca8a04' },
    3: { label: 'Good', color: '#16a34a' },
    4: { label: 'Strong', color: '#059669' },
  };

  return { score, ...labels[score], checks };
}

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, isLoading } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const handleSignUp = async () => {
    setError(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    if (!password) {
      setError('Please enter a password.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    // Check password requirements
    const { checks } = passwordStrength;
    if (!checks.minLength) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (!checks.hasUppercase) {
      setError('Password must contain at least one uppercase letter.');
      return;
    }
    if (!checks.hasLowercase) {
      setError('Password must contain at least one lowercase letter.');
      return;
    }
    if (!checks.hasDigit) {
      setError('Password must contain at least one digit.');
      return;
    }

    try {
      await signUp(email.trim(), password);
      setSuccess(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.';
      setError(message);
    }
  };

  if (success) {
    return (
      <View style={styles.container}>
        <View style={styles.successContainer}>
          <Text style={styles.successTitle}>Account Created</Text>
          <Text style={styles.successText}>
            Your account has been created successfully. Please sign in to continue.
          </Text>
          <Pressable
            style={styles.button}
            onPress={() => router.replace('/(auth)/sign-in')}
            accessibilityRole="button"
            accessibilityLabel="Go to sign in"
          >
            <Text style={styles.buttonText}>Go to Sign In</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>PokéCompanion</Text>
          <Text style={styles.subtitle}>Create your account</Text>
        </View>

        {error ? (
          <View style={styles.errorContainer} accessibilityRole="alert">
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="trainer@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              editable={!isLoading}
              accessibilityLabel="Email address"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Create a password"
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              editable={!isLoading}
              accessibilityLabel="Password"
            />
            {password.length > 0 && (
              <View style={styles.strengthContainer}>
                <View style={styles.strengthBarBackground}>
                  <View
                    style={[
                      styles.strengthBar,
                      {
                        width: `${(passwordStrength.score / 4) * 100}%`,
                        backgroundColor: passwordStrength.color,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.strengthLabel, { color: passwordStrength.color }]}>
                  {passwordStrength.label}
                </Text>
                <View style={styles.checksContainer}>
                  <Text
                    style={[
                      styles.checkItem,
                      passwordStrength.checks.minLength && styles.checkPassed,
                    ]}
                  >
                    {passwordStrength.checks.minLength ? '✓' : '○'} 8+ characters
                  </Text>
                  <Text
                    style={[
                      styles.checkItem,
                      passwordStrength.checks.hasUppercase && styles.checkPassed,
                    ]}
                  >
                    {passwordStrength.checks.hasUppercase ? '✓' : '○'} Uppercase letter
                  </Text>
                  <Text
                    style={[
                      styles.checkItem,
                      passwordStrength.checks.hasLowercase && styles.checkPassed,
                    ]}
                  >
                    {passwordStrength.checks.hasLowercase ? '✓' : '○'} Lowercase letter
                  </Text>
                  <Text
                    style={[
                      styles.checkItem,
                      passwordStrength.checks.hasDigit && styles.checkPassed,
                    ]}
                  >
                    {passwordStrength.checks.hasDigit ? '✓' : '○'} Number
                  </Text>
                </View>
              </View>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Confirm Password</Text>
            <TextInput
              style={styles.input}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm your password"
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              editable={!isLoading}
              accessibilityLabel="Confirm password"
            />
          </View>

          <Pressable
            style={[styles.button, isLoading && styles.buttonDisabled]}
            onPress={handleSignUp}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel="Create account"
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Create Account</Text>
            )}
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account?</Text>
          <Pressable
            onPress={() => router.push('/(auth)/sign-in')}
            disabled={isLoading}
            accessibilityRole="link"
            accessibilityLabel="Navigate to sign in"
          >
            <Text style={styles.linkText}>Sign In</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    backgroundColor: '#fee2e2',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: '#dc2626',
    fontSize: 14,
    textAlign: 'center',
  },
  form: {
    gap: 16,
  },
  inputGroup: {
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#f9fafb',
  },
  strengthContainer: {
    marginTop: 8,
    gap: 6,
  },
  strengthBarBackground: {
    height: 4,
    backgroundColor: '#e5e7eb',
    borderRadius: 2,
    overflow: 'hidden',
  },
  strengthBar: {
    height: '100%',
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  checksContainer: {
    gap: 2,
  },
  checkItem: {
    fontSize: 12,
    color: '#9ca3af',
  },
  checkPassed: {
    color: '#16a34a',
  },
  button: {
    backgroundColor: '#e63946',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    gap: 6,
  },
  footerText: {
    color: '#666',
    fontSize: 14,
  },
  linkText: {
    color: '#e63946',
    fontSize: 14,
    fontWeight: '600',
  },
  successContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#16a34a',
  },
  successText: {
    fontSize: 16,
    color: '#374151',
    textAlign: 'center',
  },
});
