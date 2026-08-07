import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock AsyncStorage
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(() => Promise.resolve(null)),
    setItem: vi.fn(() => Promise.resolve()),
    removeItem: vi.fn(() => Promise.resolve()),
  },
}));

// Mock fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Import after mocks
import { useAuthStore } from '../../stores/authStore';

describe('authStore', () => {
  beforeEach(() => {
    // Reset the store state between tests
    useAuthStore.setState({
      user: null,
      session: null,
      isLoading: false,
    });
    mockFetch.mockReset();
  });

  describe('initial state', () => {
    it('should have null user and session', () => {
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.session).toBeNull();
      expect(state.isLoading).toBe(false);
    });
  });

  describe('signIn', () => {
    it('should set user and session on successful sign-in', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { id: 'user-1', email: 'ash@example.com' },
            session: {
              access_token: 'token-abc',
              refresh_token: 'refresh-xyz',
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          }),
      });

      await useAuthStore.getState().signIn('ash@example.com', 'Password1');

      const state = useAuthStore.getState();
      expect(state.user).toEqual({ id: 'user-1', email: 'ash@example.com' });
      expect(state.session?.access_token).toBe('token-abc');
      expect(state.isLoading).toBe(false);
    });

    it('should throw and reset isLoading on failed sign-in', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () =>
          Promise.resolve({
            error: 'The email or password is incorrect.',
          }),
      });

      await expect(useAuthStore.getState().signIn('ash@example.com', 'wrong')).rejects.toThrow(
        'The email or password is incorrect.',
      );

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.session).toBeNull();
      expect(state.isLoading).toBe(false);
    });

    it('should set isLoading to true during sign-in', async () => {
      let loadingDuringRequest = false;
      mockFetch.mockImplementationOnce(() => {
        loadingDuringRequest = useAuthStore.getState().isLoading;
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              user: { id: 'user-1', email: 'ash@example.com' },
              session: {
                access_token: 'tok',
                refresh_token: 'ref',
                expires_at: 9999999999,
              },
            }),
        });
      });

      await useAuthStore.getState().signIn('ash@example.com', 'Password1');
      expect(loadingDuringRequest).toBe(true);
    });
  });

  describe('signUp', () => {
    it('should set user on successful sign-up (no session)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { id: 'user-2', email: 'misty@example.com' },
            message: 'Account created successfully',
          }),
      });

      await useAuthStore.getState().signUp('misty@example.com', 'Password1');

      const state = useAuthStore.getState();
      expect(state.user).toEqual({ id: 'user-2', email: 'misty@example.com' });
      expect(state.session).toBeNull();
      expect(state.isLoading).toBe(false);
    });

    it('should throw on sign-up failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: () =>
          Promise.resolve({
            error: 'Maximum user limit reached',
          }),
      });

      await expect(
        useAuthStore.getState().signUp('brock@example.com', 'Password1'),
      ).rejects.toThrow('Maximum user limit reached');
    });
  });

  describe('signOut', () => {
    it('should clear user and session on sign-out', async () => {
      // Set initial authenticated state
      useAuthStore.setState({
        user: { id: 'user-1', email: 'ash@example.com' },
        session: {
          access_token: 'tok',
          refresh_token: 'ref',
          expires_at: 9999999999,
        },
      });

      mockFetch.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({}) });

      await useAuthStore.getState().signOut();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.session).toBeNull();
      expect(state.isLoading).toBe(false);
    });

    it('should clear state even if API call fails', async () => {
      useAuthStore.setState({
        user: { id: 'user-1', email: 'ash@example.com' },
        session: {
          access_token: 'tok',
          refresh_token: 'ref',
          expires_at: 9999999999,
        },
      });

      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      await useAuthStore.getState().signOut();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.session).toBeNull();
    });
  });

  describe('isSessionExpired', () => {
    it('should return true when no session exists', () => {
      expect(useAuthStore.getState().isSessionExpired()).toBe(true);
    });

    it('should return false when session is valid', () => {
      useAuthStore.setState({
        session: {
          access_token: 'tok',
          refresh_token: 'ref',
          expires_at: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
        },
      });

      expect(useAuthStore.getState().isSessionExpired()).toBe(false);
    });

    it('should return true when session has expired', () => {
      useAuthStore.setState({
        session: {
          access_token: 'tok',
          refresh_token: 'ref',
          expires_at: Math.floor(Date.now() / 1000) - 60, // 1 minute ago
        },
      });

      expect(useAuthStore.getState().isSessionExpired()).toBe(true);
    });
  });

  describe('setSession', () => {
    it('should update session', () => {
      const newSession = {
        access_token: 'new-tok',
        refresh_token: 'new-ref',
        expires_at: 9999999999,
      };

      useAuthStore.getState().setSession(newSession);
      expect(useAuthStore.getState().session).toEqual(newSession);
    });

    it('should clear session when set to null', () => {
      useAuthStore.setState({
        session: {
          access_token: 'tok',
          refresh_token: 'ref',
          expires_at: 9999999999,
        },
      });

      useAuthStore.getState().setSession(null);
      expect(useAuthStore.getState().session).toBeNull();
    });
  });
});
