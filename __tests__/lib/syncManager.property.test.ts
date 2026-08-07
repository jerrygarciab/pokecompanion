import * as fc from 'fast-check';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock AsyncStorage
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(() => Promise.resolve(null)),
    setItem: vi.fn(() => Promise.resolve()),
    removeItem: vi.fn(() => Promise.resolve()),
  },
}));

// Mock NetInfo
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

import { getBackoffDelay, processSyncQueue } from '../../lib/syncManager';
import { useUIStore, SyncMutation } from '../../stores/uiStore';

/**
 * **Validates: Requirements 11.6**
 *
 * Property 19: Sync retry follows exponential backoff
 *
 * For any failed synchronization attempt, the system SHALL retry up to 3 times
 * with delays following exponential backoff (approximately 1s, 2s, 4s).
 * After 3 exhausted retries, the system SHALL stop retrying and preserve
 * queued changes locally.
 */
describe('Property 19: Sync retry follows exponential backoff', () => {
  beforeEach(() => {
    useUIStore.setState({
      isOffline: false,
      activeTeamSlot: null,
      selectedFormat: null,
      syncQueue: [],
    });
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Helper to generate arbitrary SyncMutation
  const syncMutationArb = fc.record({
    id: fc.uuid(),
    type: fc.constantFrom('create' as const, 'update' as const, 'delete' as const),
    teamId: fc.uuid(),
    payload: fc.dictionary(
      fc.string({ minLength: 1, maxLength: 10 }),
      fc.string({ maxLength: 20 }),
    ),
    timestamp: fc.nat({ max: 2000000000000 }),
  });

  describe('Backoff delay calculation', () => {
    it('for any attempt N (0-2), getBackoffDelay(N) equals 1000 * 2^N exactly', () => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 2 }), (attempt) => {
          const delay = getBackoffDelay(attempt);
          const expected = 1000 * Math.pow(2, attempt);
          expect(delay).toBe(expected);
        }),
        { numRuns: 100 },
      );
    });
  });

  describe('Successful sync empties queue', () => {
    it('for any number of mutations, if all syncs succeed, queue is emptied', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(syncMutationArb, { minLength: 1, maxLength: 10 }),
          async (mutations) => {
            // Reset state for each run
            useUIStore.setState({
              isOffline: false,
              syncQueue: [...mutations],
            });
            mockFetch.mockReset();
            mockFetch.mockResolvedValue({ ok: true });

            await processSyncQueue('test-token');

            expect(useUIStore.getState().syncQueue).toHaveLength(0);
          },
        ),
        { numRuns: 50 },
      );
    });
  });

  describe('Failed sync preserves mutation in queue', () => {
    it('if all syncs fail, after max retries the mutation is preserved in the queue', async () => {
      vi.useFakeTimers();

      await fc.assert(
        fc.asyncProperty(syncMutationArb, async (mutation) => {
          // Reset state
          useUIStore.setState({
            isOffline: false,
            syncQueue: [mutation],
          });
          mockFetch.mockReset();
          mockFetch.mockResolvedValue({ ok: false });

          const processPromise = processSyncQueue('test-token');

          // Advance timers for backoff delays (1s after attempt 0, 2s after attempt 1)
          await vi.advanceTimersByTimeAsync(1000);
          await vi.advanceTimersByTimeAsync(2000);
          await processPromise;

          // Mutation must be preserved (not lost)
          const queue = useUIStore.getState().syncQueue;
          expect(queue.length).toBeGreaterThanOrEqual(1);
          expect(queue[0].id).toBe(mutation.id);
        }),
        { numRuns: 30 },
      );

      vi.useRealTimers();
    });
  });

  describe('Retry count never exceeds MAX_RETRIES', () => {
    it('fetch is called at most 3 times per mutation regardless of failure pattern', async () => {
      vi.useFakeTimers();

      await fc.assert(
        fc.asyncProperty(
          syncMutationArb,
          fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }),
          async (mutation, successPattern) => {
            // Reset state
            useUIStore.setState({
              isOffline: false,
              syncQueue: [mutation],
            });
            mockFetch.mockReset();

            // Configure mock fetch to return success/failure based on pattern
            successPattern.forEach((shouldSucceed) => {
              mockFetch.mockResolvedValueOnce({ ok: shouldSucceed });
            });
            // Any additional calls also fail
            mockFetch.mockResolvedValue({ ok: false });

            const processPromise = processSyncQueue('test-token');

            // Advance timers generously to cover all possible backoff delays
            await vi.advanceTimersByTimeAsync(1000);
            await vi.advanceTimersByTimeAsync(2000);
            await vi.advanceTimersByTimeAsync(4000);
            await processPromise;

            // fetch should never be called more than 3 times (MAX_RETRIES)
            expect(mockFetch).toHaveBeenCalledTimes(
              Math.min(
                3,
                // If any attempt succeeds, it stops early
                successPattern.indexOf(true) >= 0 ? successPattern.indexOf(true) + 1 : 3,
              ),
            );
          },
        ),
        { numRuns: 50 },
      );

      vi.useRealTimers();
    });
  });
});
