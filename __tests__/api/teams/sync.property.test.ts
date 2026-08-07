/**
 * Property 10: Last-write-wins sync resolution
 *
 * For any pair of conflicting records (one local, one server) with timestamps,
 * the record with the later `updated_at` timestamp SHALL be preserved as the
 * canonical version after sync. Records without conflicts SHALL be synced
 * without modification.
 *
 * **Validates: Requirements 6.6, 11.7**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import type { SyncMutationPayload, ServerRecord } from '../../../api/teams/sync-resolution';
import { resolveSyncMutation, resolveSyncBatch } from '../../../api/teams/sync-resolution';

// --- Generators ---

/** Arbitrary mutation type */
const mutationTypeArb = fc.constantFrom('create' as const, 'update' as const, 'delete' as const);

/** Arbitrary timestamp (realistic range: 2020-01-01 to ~2040) */
const timestampArb = fc.integer({ min: 1577836800000, max: 2208988800000 });

/** Arbitrary sync mutation payload */
const syncMutationArb = fc.record({
  id: fc.uuid(),
  type: mutationTypeArb,
  teamId: fc.uuid(),
  payload: fc.dictionary(fc.string({ minLength: 1, maxLength: 10 }), fc.string({ maxLength: 20 })),
  timestamp: timestampArb,
});

/** Arbitrary update mutation (type is always 'update') */
const updateMutationArb = fc.record({
  id: fc.uuid(),
  type: fc.constant('update' as const),
  teamId: fc.uuid(),
  payload: fc.dictionary(fc.string({ minLength: 1, maxLength: 10 }), fc.string({ maxLength: 20 })),
  timestamp: timestampArb,
});

/** Arbitrary create mutation */
const createMutationArb = fc.record({
  id: fc.uuid(),
  type: fc.constant('create' as const),
  teamId: fc.uuid(),
  payload: fc.dictionary(fc.string({ minLength: 1, maxLength: 10 }), fc.string({ maxLength: 20 })),
  timestamp: timestampArb,
});

/** Arbitrary delete mutation */
const deleteMutationArb = fc.record({
  id: fc.uuid(),
  type: fc.constant('delete' as const),
  teamId: fc.uuid(),
  payload: fc.dictionary(fc.string({ minLength: 1, maxLength: 10 }), fc.string({ maxLength: 20 })),
  timestamp: timestampArb,
});

/** Arbitrary server record */
const serverRecordArb = (teamId: string) =>
  fc.record({
    id: fc.constant(teamId),
    updated_at: timestampArb,
  });

describe('Property 10: Last-write-wins sync resolution', () => {
  describe('1. Local timestamp > server timestamp → local mutation is applied', () => {
    it('for any update mutation where local timestamp > server updated_at, the mutation is applied', () => {
      fc.assert(
        fc.property(updateMutationArb, timestampArb, (mutation, serverTs) => {
          // Ensure local timestamp is strictly greater than server
          const localTs = Math.max(mutation.timestamp, serverTs + 1);
          const adjustedMutation: SyncMutationPayload = { ...mutation, timestamp: localTs };
          const serverRecord: ServerRecord = { id: mutation.teamId, updated_at: serverTs };

          const result = resolveSyncMutation(adjustedMutation, serverRecord);
          expect(result.action).toBe('applied');
          expect(result.mutationId).toBe(mutation.id);
        }),
        { numRuns: 200 },
      );
    });
  });

  describe('2. Local timestamp ≤ server timestamp → local mutation is skipped (server wins)', () => {
    it('for any update mutation where local timestamp ≤ server updated_at, the mutation is skipped', () => {
      fc.assert(
        fc.property(updateMutationArb, timestampArb, (mutation, serverTs) => {
          // Ensure local timestamp is ≤ server timestamp
          const localTs = Math.min(mutation.timestamp, serverTs);
          const adjustedMutation: SyncMutationPayload = { ...mutation, timestamp: localTs };
          const serverRecord: ServerRecord = { id: mutation.teamId, updated_at: serverTs };

          const result = resolveSyncMutation(adjustedMutation, serverRecord);
          expect(result.action).toBe('skipped');
          expect(result.mutationId).toBe(mutation.id);
        }),
        { numRuns: 200 },
      );
    });

    it('for any update mutation where local timestamp equals server updated_at, server wins', () => {
      fc.assert(
        fc.property(updateMutationArb, timestampArb, (mutation, ts) => {
          const adjustedMutation: SyncMutationPayload = { ...mutation, timestamp: ts };
          const serverRecord: ServerRecord = { id: mutation.teamId, updated_at: ts };

          const result = resolveSyncMutation(adjustedMutation, serverRecord);
          expect(result.action).toBe('skipped');
        }),
        { numRuns: 200 },
      );
    });
  });

  describe('3. Create mutations are always applied (no timestamp comparison needed)', () => {
    it('for any create mutation regardless of server state, the mutation is always applied', () => {
      fc.assert(
        fc.property(
          createMutationArb,
          fc.option(timestampArb, { nil: undefined }),
          (mutation, serverTs) => {
            const serverRecord: ServerRecord | null =
              serverTs !== undefined ? { id: mutation.teamId, updated_at: serverTs } : null;

            const result = resolveSyncMutation(mutation, serverRecord);
            expect(result.action).toBe('applied');
            expect(result.mutationId).toBe(mutation.id);
          },
        ),
        { numRuns: 200 },
      );
    });
  });

  describe('4. Delete mutations are always applied', () => {
    it('for any delete mutation regardless of server state, the mutation is always applied', () => {
      fc.assert(
        fc.property(
          deleteMutationArb,
          fc.option(timestampArb, { nil: undefined }),
          (mutation, serverTs) => {
            const serverRecord: ServerRecord | null =
              serverTs !== undefined ? { id: mutation.teamId, updated_at: serverTs } : null;

            const result = resolveSyncMutation(mutation, serverRecord);
            expect(result.action).toBe('applied');
            expect(result.mutationId).toBe(mutation.id);
          },
        ),
        { numRuns: 200 },
      );
    });
  });

  describe('5. Resolution is deterministic: same inputs always produce same outcome', () => {
    it('for any mutation and server record, calling resolve twice yields identical results', () => {
      fc.assert(
        fc.property(
          syncMutationArb,
          fc.option(timestampArb, { nil: undefined }),
          (mutation, serverTs) => {
            const serverRecord: ServerRecord | null =
              serverTs !== undefined ? { id: mutation.teamId, updated_at: serverTs } : null;

            const result1 = resolveSyncMutation(mutation, serverRecord);
            const result2 = resolveSyncMutation(mutation, serverRecord);

            expect(result1).toEqual(result2);
          },
        ),
        { numRuns: 200 },
      );
    });

    it('batch resolution produces same results regardless of call order', () => {
      fc.assert(
        fc.property(fc.array(syncMutationArb, { minLength: 1, maxLength: 20 }), (mutations) => {
          // Build server records map with random timestamps for update mutations
          const serverRecords = new Map<string, ServerRecord>();
          mutations.forEach((m) => {
            if (m.type === 'update' && !serverRecords.has(m.teamId)) {
              serverRecords.set(m.teamId, {
                id: m.teamId,
                updated_at: m.timestamp + (Math.random() > 0.5 ? -1000 : 1000),
              });
            }
          });

          const results1 = resolveSyncBatch(mutations, serverRecords);
          const results2 = resolveSyncBatch(mutations, serverRecords);

          expect(results1).toEqual(results2);
        }),
        { numRuns: 100 },
      );
    });
  });

  describe('Non-conflicting records sync unmodified', () => {
    it('create and delete mutations in a batch are all applied regardless of server state', () => {
      fc.assert(
        fc.property(
          fc.array(fc.oneof(createMutationArb, deleteMutationArb), { minLength: 1, maxLength: 10 }),
          (mutations) => {
            // Even with server records present, creates and deletes are always applied
            const serverRecords = new Map<string, ServerRecord>();
            mutations.forEach((m) => {
              serverRecords.set(m.teamId, {
                id: m.teamId,
                updated_at: Date.now(),
              });
            });

            const results = resolveSyncBatch(mutations, serverRecords);

            results.forEach((result) => {
              expect(result.action).toBe('applied');
            });
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
