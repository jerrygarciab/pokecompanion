import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export interface User {
  id: string;
  email: string;
}

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number; // Unix timestamp in seconds
}

export interface AuthStore {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setSession: (session: Session | null) => void;
  isSessionExpired: () => boolean;
}

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

export const useAuthStore = create(
  persist<AuthStore>(
    (set, get) => ({
      user: null,
      session: null,
      isLoading: false,

      signIn: async (email: string, password: string) => {
        set({ isLoading: true });
        try {
          const response = await fetch(`${API_BASE}/api/auth/sign-in`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });

          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.error ?? 'Sign in failed');
          }

          set({
            user: data.user,
            session: data.session,
            isLoading: false,
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      signUp: async (email: string, password: string) => {
        set({ isLoading: true });
        try {
          const response = await fetch(`${API_BASE}/api/auth/sign-up`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });

          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.error ?? 'Sign up failed');
          }

          set({
            user: data.user,
            session: null, // Sign-up doesn't return a session; user needs to sign in
            isLoading: false,
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      signOut: async () => {
        set({ isLoading: true });
        try {
          const session = get().session;
          if (session) {
            await fetch(`${API_BASE}/api/auth/sign-out`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              },
            });
          }
        } catch {
          // Sign out locally even if the API call fails
        } finally {
          set({ user: null, session: null, isLoading: false });
        }
      },

      setSession: (session: Session | null) => {
        set({ session });
      },

      isSessionExpired: () => {
        const { session } = get();
        if (!session) return true;
        const nowSeconds = Math.floor(Date.now() / 1000);
        return nowSeconds >= session.expires_at;
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) =>
        ({
          user: state.user,
          session: state.session,
        }) as AuthStore,
    },
  ),
);
