import type { NetInfoState } from '@react-native-community/netinfo';
import NetInfo from '@react-native-community/netinfo';

import type { SyncMutation } from '../stores/uiStore';
import { useUIStore } from '../stores/uiStore';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000; // 1s, 2s, 4s exponential backoff

let isSyncing = false;
let unsubscribe: (() => void) | null = null;

/**
 * Computes exponential backoff delay for a given attempt (0-indexed).
 * Attempt 0 = 1s, attempt 1 = 2s, attempt 2 = 4s
 */
export function getBackoffDelay(attempt: number): number {
  return BASE_DELAY_MS * Math.pow(2, attempt);
}

/**
 * Sleeps for the given duration in milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Posts a single mutation to the sync API endpoint.
 * Returns true if the mutation was synced successfully.
 */
async function postMutation(mutation: SyncMutation, accessToken: string): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/api/teams/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        mutations: [mutation],
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Processes the sync queue in FIFO order with exponential backoff on failure.
 * Each mutation is retried up to MAX_RETRIES times (delays: 1s, 2s, 4s).
 * On exhausted retries, the mutation is re-enqueued for later and processing stops.
 */
export async function processSyncQueue(accessToken: string): Promise<void> {
  if (isSyncing) return;
  isSyncing = true;

  try {
    while (useUIStore.getState().syncQueue.length > 0) {
      // Check we're still online before each mutation
      if (useUIStore.getState().isOffline) break;

      const mutation = useUIStore.getState().dequeueSync();
      if (!mutation) break;

      let success = false;
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        success = await postMutation(mutation, accessToken);
        if (success) break;

        // Don't wait after the last failed attempt
        if (attempt < MAX_RETRIES - 1) {
          await sleep(getBackoffDelay(attempt));
        }
      }

      if (!success) {
        // Re-enqueue the failed mutation at the front (preserve FIFO semantics)
        const currentState = useUIStore.getState();
        useUIStore.setState({
          syncQueue: [mutation, ...currentState.syncQueue],
        });
        break; // Stop processing — will retry on next connectivity restore
      }
    }
  } finally {
    isSyncing = false;
  }
}

/**
 * Handles network state changes.
 * Updates the uiStore.isOffline flag and triggers sync when connectivity is restored.
 */
function handleNetworkChange(state: NetInfoState): void {
  const isOffline = !(state.isConnected && state.isInternetReachable !== false);
  const store = useUIStore.getState();
  const wasOffline = store.isOffline;

  store.setOffline(isOffline);

  // If connectivity just restored and there are pending mutations, sync them
  if (wasOffline && !isOffline && store.syncQueue.length > 0) {
    // Get access token from auth store (lazy import to avoid circular deps)
    const { useAuthStore } = require('../stores/authStore');
    const session = useAuthStore.getState().session;
    if (session?.access_token) {
      processSyncQueue(session.access_token);
    }
  }
}

/**
 * Initializes the NetInfo listener for offline detection.
 * Should be called once on app startup (e.g., in the root layout).
 * Returns a cleanup function to unsubscribe.
 */
export function initNetworkListener(): () => void {
  if (unsubscribe) {
    // Already initialized — return existing cleanup
    return unsubscribe;
  }

  unsubscribe = NetInfo.addEventListener(handleNetworkChange);

  // Also do an initial check
  NetInfo.fetch().then(handleNetworkChange);

  return () => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  };
}
