import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock AsyncStorage
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(() => Promise.resolve(null)),
    setItem: vi.fn(() => Promise.resolve()),
    removeItem: vi.fn(() => Promise.resolve()),
  },
}));

// Mock NetInfo — use inline vi.fn() since vi.mock is hoisted
vi.mock('@react-native-community/netinfo', () => ({
  default: {
    addEventListener: vi.fn(() => vi.fn()),
    fetch: vi.fn(() => Promise.resolve({ isConnected: true, isInternetReachable: true })),
  },
}));

// Mock authStore
vi.mock('../../stores/authStore', () => ({
  useAuthStore: {
    getState: vi.fn(() => ({
      session: { access_token: 'test-token' },
    })),
  },
}));

// Mock fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

import NetInfo from '@react-native-community/netinfo';

import { getBackoffDelay, processSyncQueue, initNetworkListener } from '../../lib/syncManager';
import type { SyncMutation } from '../../stores/uiStore';
import { useUIStore } from '../../stores/uiStore';

describe('syncManager', () => {
  beforeEach(() => {
    useUIStore.setState({
      isOffline: false,
      activeTeamSlot: null,
      selectedFormat: null,
      syncQueue: [],
    });
    mockFetch.mockReset();
    vi.mocked(NetInfo.addEventListener).mockClear();
    vi.mocked(NetInfo.fetch).mockClear();
    vi.mocked(NetInfo.addEventListener).mockReturnValue(vi.fn());
    vi.mocked(NetInfo.fetch).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getBackoffDelay', () => {
    it('should return 1000ms for attempt 0', () => {
      expect(getBackoffDelay(0)).toBe(1000);
    });

    it('should return 2000ms for attempt 1', () => {
      expect(getBackoffDelay(1)).toBe(2000);
    });

    it('should return 4000ms for attempt 2', () => {
      expect(getBackoffDelay(2)).toBe(4000);
    });
  });

  describe('processSyncQueue', () => {
    it('should process all mutations in FIFO order on success', async () => {
      const mutations: SyncMutation[] = [
        {
          id: 'mut-1',
          type: 'create',
          teamId: 'team-1',
          payload: { name: 'Team A' },
          timestamp: 1000,
        },
        {
          id: 'mut-2',
          type: 'update',
          teamId: 'team-2',
          payload: { name: 'Team B' },
          timestamp: 2000,
        },
      ];
      useUIStore.setState({ syncQueue: mutations });

      mockFetch.mockResolvedValue({ ok: true });

      await processSyncQueue('test-token');

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(useUIStore.getState().syncQueue).toHaveLength(0);
    });

    it('should call the sync endpoint with correct payload', async () => {
      const mutation: SyncMutation = {
        id: 'mut-1',
        type: 'create',
        teamId: 'team-1',
        payload: { name: 'My Team' },
        timestamp: 1000,
      };
      useUIStore.setState({ syncQueue: [mutation] });

      mockFetch.mockResolvedValue({ ok: true });

      await processSyncQueue('my-access-token');

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/teams/sync'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            Authorization: 'Bearer my-access-token',
          }),
          body: JSON.stringify({ mutations: [mutation] }),
        }),
      );
    });

    it('should do nothing when queue is empty', async () => {
      await processSyncQueue('test-token');
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should re-enqueue mutation and stop on exhausted retries', async () => {
      vi.useFakeTimers();

      const mutation: SyncMutation = {
        id: 'mut-1',
        type: 'create',
        teamId: 'team-1',
        payload: {},
        timestamp: 1000,
      };
      useUIStore.setState({ syncQueue: [mutation] });

      mockFetch.mockResolvedValue({ ok: false });

      const processPromise = processSyncQueue('test-token');

      // Advance timers to handle the sleep calls (1s + 2s backoff between retries)
      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(2000);
      await processPromise;

      // Should have tried 3 times (max retries)
      expect(mockFetch).toHaveBeenCalledTimes(3);
      // Mutation should be re-enqueued
      expect(useUIStore.getState().syncQueue).toHaveLength(1);
      expect(useUIStore.getState().syncQueue[0].id).toBe('mut-1');

      vi.useRealTimers();
    });

    it('should stop processing when device goes offline mid-sync', async () => {
      const mutations: SyncMutation[] = [
        { id: 'mut-1', type: 'create', teamId: 'team-1', payload: {}, timestamp: 1000 },
        { id: 'mut-2', type: 'update', teamId: 'team-2', payload: {}, timestamp: 2000 },
      ];
      useUIStore.setState({ syncQueue: mutations });

      // First call succeeds, then set offline
      mockFetch.mockImplementationOnce(() => {
        useUIStore.getState().setOffline(true);
        return Promise.resolve({ ok: true });
      });

      await processSyncQueue('test-token');

      // Only processed the first mutation
      expect(mockFetch).toHaveBeenCalledTimes(1);
      // Second mutation should still be in the queue
      expect(useUIStore.getState().syncQueue).toHaveLength(1);
      expect(useUIStore.getState().syncQueue[0].id).toBe('mut-2');
    });
  });

  describe('initNetworkListener', () => {
    it('should register a NetInfo event listener', () => {
      const cleanup = initNetworkListener();
      expect(NetInfo.addEventListener).toHaveBeenCalledTimes(1);
      expect(NetInfo.addEventListener).toHaveBeenCalledWith(expect.any(Function));
      cleanup();
    });

    it('should perform an initial fetch of network state', () => {
      const cleanup = initNetworkListener();
      expect(NetInfo.fetch).toHaveBeenCalledTimes(1);
      cleanup();
    });

    it('should return a cleanup function', () => {
      const mockUnsubscribe = vi.fn();
      vi.mocked(NetInfo.addEventListener).mockReturnValue(mockUnsubscribe);

      const cleanup = initNetworkListener();
      cleanup();

      expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
    });
  });
});
