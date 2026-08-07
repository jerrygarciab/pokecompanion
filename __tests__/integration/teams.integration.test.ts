/**
 * Integration tests for Team CRUD and Offline Sync
 *
 * Tests the full lifecycle of team operations (create → read → update → delete)
 * and verifies offline sync behavior (enqueue mutation → reconnect → sync).
 *
 * Validates: Requirements 6.1, 6.6, 11.5
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// --- Mocks ---

// Mock environment variables
vi.stubEnv('SUPABASE_URL', 'https://test.supabase.co');
vi.stubEnv('SUPABASE_ANON_KEY', 'test-anon-key');
vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
vi.stubEnv('ALLOWED_ORIGIN', 'http://localhost:3000');

// In-memory team store to simulate Supabase
let teamsDb: Record<string, any> = {};

// Mock Supabase
vi.mock('../../api/_lib/supabase', () => {
  const createMockQueryBuilder = () => {
    const table = '';
    const filters: Record<string, any> = {};
    let insertData: any = null;
    let updateData: any = null;
    let isDelete = false;
    let orderField = '';
    let orderAsc = false;
    let limitVal = 50;
    let selectFields = '*';
    let isSingle = false;

    const builder: any = {
      select(fields?: string) {
        if (fields) selectFields = fields;
        return builder;
      },
      insert(data: any) {
        insertData = data;
        return builder;
      },
      update(data: any) {
        updateData = data;
        return builder;
      },
      delete() {
        isDelete = true;
        return builder;
      },
      eq(field: string, value: any) {
        filters[field] = value;
        return builder;
      },
      order(field: string, opts?: { ascending?: boolean }) {
        orderField = field;
        orderAsc = opts?.ascending ?? true;
        return builder;
      },
      limit(n: number) {
        limitVal = n;
        return builder;
      },
      single() {
        isSingle = true;
        // Execute the operation
        return builder._execute();
      },
      _execute() {
        // Handle insert
        if (insertData) {
          const id = insertData.id || `team-${Date.now()}-${Math.random().toString(36).slice(2)}`;
          const now = new Date().toISOString();
          const team = {
            id,
            user_id: insertData.user_id,
            name: insertData.name,
            format: insertData.format,
            pokemon: insertData.pokemon,
            is_shared: false,
            created_at: insertData.created_at || now,
            updated_at: insertData.updated_at || now,
          };

          // Check unique constraint (user_id + name)
          const duplicate = Object.values(teamsDb).find(
            (t: any) => t.user_id === team.user_id && t.name === team.name,
          );
          if (duplicate) {
            return {
              data: null,
              error: { code: '23505', message: 'duplicate key value violates unique constraint' },
            };
          }

          teamsDb[id] = team;
          return { data: team, error: null };
        }

        // Handle update
        if (updateData && filters.id) {
          const existing = teamsDb[filters.id];
          if (!existing) {
            return { data: null, error: { code: 'PGRST116', message: 'No rows found' } };
          }

          // Check unique constraint for name change
          if (updateData.name && updateData.name !== existing.name) {
            const duplicate = Object.values(teamsDb).find(
              (t: any) =>
                t.user_id === existing.user_id && t.name === updateData.name && t.id !== filters.id,
            );
            if (duplicate) {
              return {
                data: null,
                error: { code: '23505', message: 'duplicate key value violates unique constraint' },
              };
            }
          }

          const updated = { ...existing, ...updateData };
          teamsDb[filters.id] = updated;
          return { data: updated, error: null };
        }

        // Handle delete
        if (isDelete && filters.id) {
          if (!teamsDb[filters.id]) {
            return { data: null, error: null };
          }
          delete teamsDb[filters.id];
          return { data: null, error: null };
        }

        // Handle select
        if (filters.id) {
          const team = teamsDb[filters.id];
          if (!team) {
            if (isSingle) {
              return { data: null, error: { code: 'PGRST116', message: 'No rows found' } };
            }
            return { data: [], error: null };
          }
          return { data: isSingle ? team : [team], error: null };
        }

        // List all teams
        const allTeams = Object.values(teamsDb);
        const sorted = allTeams.sort((a: any, b: any) => {
          const aVal = new Date(a[orderField] || a.updated_at).getTime();
          const bVal = new Date(b[orderField] || b.updated_at).getTime();
          return orderAsc ? aVal - bVal : bVal - aVal;
        });
        return { data: sorted.slice(0, limitVal), error: null };
      },
      then(resolve: any, reject?: any) {
        // Make it thenable to support await without .single()
        try {
          const result = builder._execute();
          resolve(result);
        } catch (e) {
          if (reject) reject(e);
        }
      },
    };

    return builder;
  };

  return {
    supabaseAdmin: {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'test-user-id', email: 'user@test.com' } },
          error: null,
        }),
      },
    },
    createUserClient: vi.fn(() => ({
      from: () => createMockQueryBuilder(),
    })),
  };
});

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
      session: { access_token: 'test-access-token' },
    })),
  },
}));

import teamsIdHandler from '../../api/teams/[teamId]';
import teamsIndexHandler from '../../api/teams/index';
import { processSyncQueue } from '../../lib/syncManager';
import type { SyncMutation } from '../../stores/uiStore';
import { useUIStore } from '../../stores/uiStore';

// --- Test Helpers ---

function createMockRequest(options: {
  method?: string;
  body?: unknown;
  query?: Record<string, string>;
  headers?: Record<string, string | undefined>;
}): VercelRequest {
  return {
    method: options.method ?? 'GET',
    body: options.body,
    query: options.query ?? {},
    headers: {
      origin: 'http://localhost:3000',
      authorization: 'Bearer test-access-token',
      'content-length': options.body ? String(JSON.stringify(options.body).length) : '0',
      ...options.headers,
    },
  } as unknown as VercelRequest;
}

function createMockResponse(): VercelResponse & {
  _status: number | null;
  _headers: Record<string, string | string[]>;
  _body: unknown;
  _ended: boolean;
} {
  const res: any = {
    _status: null as number | null,
    _headers: {} as Record<string, string | string[]>,
    _body: undefined as unknown,
    _ended: false,
    status(code: number) {
      res._status = code;
      return res;
    },
    setHeader(key: string, value: string | string[]) {
      res._headers[key] = value;
      return res;
    },
    json(body: unknown) {
      res._body = body;
      return res;
    },
    end() {
      res._ended = true;
      return res;
    },
  };
  return res;
}

// Valid team payload that satisfies the teamSchema
const validTeamPayload = {
  name: 'My Competitive Team',
  format: 'vgc' as const,
  pokemon: [
    {
      pokemonId: 6,
      name: 'Charizard',
      moves: ['Flamethrower', 'Air Slash', 'Dragon Pulse', 'Protect'],
      item: 'Life Orb',
      ability: 'Solar Power',
      evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 },
      nature: 'Timid',
    },
  ],
};

// --- Test Suite ---

describe('Integration: Team CRUD Lifecycle', () => {
  beforeEach(() => {
    teamsDb = {};
    vi.clearAllMocks();
    useUIStore.setState({
      isOffline: false,
      activeTeamSlot: null,
      selectedFormat: null,
      syncQueue: [],
    });
  });

  describe('Create → Read → Update → Delete lifecycle (Req 6.1)', () => {
    it('POST /api/teams creates a team and returns it', async () => {
      const req = createMockRequest({
        method: 'POST',
        body: validTeamPayload,
      });
      const res = createMockResponse();

      await teamsIndexHandler(req, res);

      expect(res._status).toBe(201);
      const body = res._body as any;
      expect(body.team).toBeDefined();
      expect(body.team.name).toBe('My Competitive Team');
      expect(body.team.format).toBe('vgc');
      expect(body.team.pokemon).toHaveLength(1);
      expect(body.team.pokemon[0].name).toBe('Charizard');
      expect(body.team.id).toBeDefined();
    });

    it('GET /api/teams lists the created team', async () => {
      // First create a team
      const createReq = createMockRequest({
        method: 'POST',
        body: validTeamPayload,
      });
      const createRes = createMockResponse();
      await teamsIndexHandler(createReq, createRes);
      expect(createRes._status).toBe(201);

      // Now list teams
      const listReq = createMockRequest({ method: 'GET' });
      const listRes = createMockResponse();
      await teamsIndexHandler(listReq, listRes);

      expect(listRes._status).toBe(200);
      const body = listRes._body as any;
      expect(body.teams).toHaveLength(1);
      expect(body.teams[0].name).toBe('My Competitive Team');
    });

    it('PUT /api/teams/[id] updates the team', async () => {
      // Create a team
      const createReq = createMockRequest({
        method: 'POST',
        body: validTeamPayload,
      });
      const createRes = createMockResponse();
      await teamsIndexHandler(createReq, createRes);
      const teamId = (createRes._body as any).team.id;

      // Update the team
      const updatedPayload = {
        ...validTeamPayload,
        name: 'Updated Team Name',
      };
      const updateReq = createMockRequest({
        method: 'PUT',
        body: updatedPayload,
        query: { teamId },
      });
      const updateRes = createMockResponse();
      await teamsIdHandler(updateReq, updateRes);

      expect(updateRes._status).toBe(200);
      const body = updateRes._body as any;
      expect(body.team.name).toBe('Updated Team Name');
      expect(body.team.id).toBe(teamId);
    });

    it('DELETE /api/teams/[id] removes the team (204)', async () => {
      // Create a team
      const createReq = createMockRequest({
        method: 'POST',
        body: validTeamPayload,
      });
      const createRes = createMockResponse();
      await teamsIndexHandler(createReq, createRes);
      const teamId = (createRes._body as any).team.id;

      // Delete the team
      const deleteReq = createMockRequest({
        method: 'DELETE',
        query: { teamId },
      });
      const deleteRes = createMockResponse();
      await teamsIdHandler(deleteReq, deleteRes);

      expect(deleteRes._status).toBe(204);
      expect(deleteRes._ended).toBe(true);

      // Verify team is gone
      const listReq = createMockRequest({ method: 'GET' });
      const listRes = createMockResponse();
      await teamsIndexHandler(listReq, listRes);

      expect(listRes._status).toBe(200);
      expect((listRes._body as any).teams).toHaveLength(0);
    });

    it('full create → read → update → delete lifecycle in sequence', async () => {
      // 1. Create
      const createReq = createMockRequest({
        method: 'POST',
        body: validTeamPayload,
      });
      const createRes = createMockResponse();
      await teamsIndexHandler(createReq, createRes);
      expect(createRes._status).toBe(201);
      const teamId = (createRes._body as any).team.id;

      // 2. Read (GET by ID)
      const getReq = createMockRequest({
        method: 'GET',
        query: { teamId },
      });
      const getRes = createMockResponse();
      await teamsIdHandler(getReq, getRes);
      expect(getRes._status).toBe(200);
      expect((getRes._body as any).team.name).toBe('My Competitive Team');

      // 3. Update
      const updateReq = createMockRequest({
        method: 'PUT',
        body: { ...validTeamPayload, name: 'Renamed Team' },
        query: { teamId },
      });
      const updateRes = createMockResponse();
      await teamsIdHandler(updateReq, updateRes);
      expect(updateRes._status).toBe(200);
      expect((updateRes._body as any).team.name).toBe('Renamed Team');

      // 4. Delete
      const deleteReq = createMockRequest({
        method: 'DELETE',
        query: { teamId },
      });
      const deleteRes = createMockResponse();
      await teamsIdHandler(deleteReq, deleteRes);
      expect(deleteRes._status).toBe(204);

      // 5. Verify deleted — GET returns 404
      const verifyReq = createMockRequest({
        method: 'GET',
        query: { teamId },
      });
      const verifyRes = createMockResponse();
      await teamsIdHandler(verifyReq, verifyRes);
      expect(verifyRes._status).toBe(404);
    });
  });

  describe('Offline sync: enqueue → reconnect → processSyncQueue (Req 6.6, 11.5)', () => {
    const mockFetch = vi.fn();

    beforeEach(() => {
      global.fetch = mockFetch;
      mockFetch.mockReset();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('enqueues mutations while offline and processes them on reconnect', async () => {
      // Simulate going offline
      useUIStore.getState().setOffline(true);

      // Enqueue a create mutation (simulating user creating team offline)
      const mutation: SyncMutation = {
        id: 'sync-mut-1',
        type: 'create',
        teamId: 'offline-team-1',
        payload: {
          name: 'Offline Team',
          format: 'vgc',
          pokemon: validTeamPayload.pokemon,
        },
        timestamp: Date.now(),
      };
      useUIStore.getState().enqueueSync(mutation);

      expect(useUIStore.getState().syncQueue).toHaveLength(1);

      // Simulate reconnecting
      useUIStore.getState().setOffline(false);

      // Mock fetch to succeed
      mockFetch.mockResolvedValue({ ok: true });

      // Process sync queue (this is what fires on reconnect)
      await processSyncQueue('test-access-token');

      // Verify the sync endpoint was called with the mutation
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/teams/sync'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-access-token',
          }),
          body: JSON.stringify({ mutations: [mutation] }),
        }),
      );

      // Queue should be empty after successful sync
      expect(useUIStore.getState().syncQueue).toHaveLength(0);
    });

    it('processes multiple queued mutations in FIFO order', async () => {
      // Enqueue multiple mutations
      const mutations: SyncMutation[] = [
        {
          id: 'sync-mut-1',
          type: 'create',
          teamId: 'offline-team-1',
          payload: { name: 'Team 1', format: 'vgc', pokemon: validTeamPayload.pokemon },
          timestamp: Date.now(),
        },
        {
          id: 'sync-mut-2',
          type: 'update',
          teamId: 'offline-team-1',
          payload: { name: 'Team 1 Updated', format: 'vgc', pokemon: validTeamPayload.pokemon },
          timestamp: Date.now() + 1000,
        },
        {
          id: 'sync-mut-3',
          type: 'delete',
          teamId: 'offline-team-1',
          payload: {},
          timestamp: Date.now() + 2000,
        },
      ];

      mutations.forEach((m) => useUIStore.getState().enqueueSync(m));
      expect(useUIStore.getState().syncQueue).toHaveLength(3);

      // Mock fetch to succeed
      mockFetch.mockResolvedValue({ ok: true });

      // Process queue
      await processSyncQueue('test-access-token');

      // All 3 mutations should have been sent
      expect(mockFetch).toHaveBeenCalledTimes(3);

      // Verify FIFO order: first call should contain mut-1
      const firstCallBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(firstCallBody.mutations[0].id).toBe('sync-mut-1');

      const secondCallBody = JSON.parse(mockFetch.mock.calls[1][1].body);
      expect(secondCallBody.mutations[0].id).toBe('sync-mut-2');

      const thirdCallBody = JSON.parse(mockFetch.mock.calls[2][1].body);
      expect(thirdCallBody.mutations[0].id).toBe('sync-mut-3');

      // Queue should be empty
      expect(useUIStore.getState().syncQueue).toHaveLength(0);
    });

    it('re-enqueues failed mutations for later retry', async () => {
      vi.useFakeTimers();

      const mutation: SyncMutation = {
        id: 'sync-mut-fail',
        type: 'update',
        teamId: 'team-x',
        payload: { name: 'Failing Team', format: 'casual', pokemon: validTeamPayload.pokemon },
        timestamp: Date.now(),
      };
      useUIStore.getState().enqueueSync(mutation);

      // Mock fetch to always fail
      mockFetch.mockResolvedValue({ ok: false });

      const processPromise = processSyncQueue('test-access-token');

      // Advance timers for backoff: 1s + 2s
      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(2000);
      await processPromise;

      // 3 attempts (max retries)
      expect(mockFetch).toHaveBeenCalledTimes(3);

      // Mutation should be re-enqueued
      expect(useUIStore.getState().syncQueue).toHaveLength(1);
      expect(useUIStore.getState().syncQueue[0].id).toBe('sync-mut-fail');

      vi.useRealTimers();
    });
  });
});
