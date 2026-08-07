/**
 * Pure sync resolution logic for last-write-wins strategy.
 *
 * This module contains no I/O dependencies (no Supabase, no middleware) so it
 * can be imported directly by property tests without mocking infrastructure.
 *
 * Requirements: 6.6, 11.7
 */

/**
 * A mutation sent from the client for offline sync.
 */
export interface SyncMutationPayload {
  id: string;
  type: 'create' | 'update' | 'delete';
  teamId: string;
  payload: Record<string, unknown>;
  timestamp: number; // Client mutation timestamp (ms since epoch)
}

/**
 * Server-side record metadata used for conflict resolution.
 */
export interface ServerRecord {
  id: string;
  updated_at: number; // Server's last updated timestamp (ms since epoch)
}

/**
 * Result of resolving a single sync mutation against the server state.
 */
export interface SyncResolutionResult {
  mutationId: string;
  action: 'applied' | 'skipped';
  reason: string;
}

/**
 * Pure function implementing last-write-wins sync resolution.
 *
 * Rules:
 * - For 'update' mutations: compare mutation timestamp with server's updated_at.
 *   If mutation timestamp > server updated_at → apply (client wins).
 *   If mutation timestamp ≤ server updated_at → skip (server wins).
 * - For 'create' mutations: always applied (no timestamp comparison needed).
 * - For 'delete' mutations: always applied (no timestamp comparison needed).
 */
export function resolveSyncMutation(
  mutation: SyncMutationPayload,
  serverRecord: ServerRecord | null,
): SyncResolutionResult {
  if (mutation.type === 'create') {
    return {
      mutationId: mutation.id,
      action: 'applied',
      reason: 'Create mutations are always applied',
    };
  }

  if (mutation.type === 'delete') {
    return {
      mutationId: mutation.id,
      action: 'applied',
      reason: 'Delete mutations are always applied',
    };
  }

  // Update mutations use last-write-wins
  if (!serverRecord) {
    return {
      mutationId: mutation.id,
      action: 'applied',
      reason: 'No server record found, applying update',
    };
  }

  if (mutation.timestamp > serverRecord.updated_at) {
    return {
      mutationId: mutation.id,
      action: 'applied',
      reason: 'Client timestamp is newer than server (client wins)',
    };
  }

  return {
    mutationId: mutation.id,
    action: 'skipped',
    reason: 'Server timestamp is newer or equal (server wins)',
  };
}

/**
 * Resolve a batch of sync mutations against server records.
 */
export function resolveSyncBatch(
  mutations: SyncMutationPayload[],
  serverRecords: Map<string, ServerRecord>,
): SyncResolutionResult[] {
  return mutations.map((mutation) => {
    const serverRecord = serverRecords.get(mutation.teamId) ?? null;
    return resolveSyncMutation(mutation, serverRecord);
  });
}
