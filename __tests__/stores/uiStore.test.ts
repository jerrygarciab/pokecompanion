import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock AsyncStorage
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(() => Promise.resolve(null)),
    setItem: vi.fn(() => Promise.resolve()),
    removeItem: vi.fn(() => Promise.resolve()),
  },
}));

import type { SyncMutation } from '../../stores/uiStore';
import { useUIStore } from '../../stores/uiStore';

describe('uiStore', () => {
  beforeEach(() => {
    useUIStore.setState({
      isOffline: false,
      activeTeamSlot: null,
      selectedFormat: null,
      syncQueue: [],
    });
  });

  describe('initial state', () => {
    it('should start online with empty sync queue', () => {
      const state = useUIStore.getState();
      expect(state.isOffline).toBe(false);
      expect(state.activeTeamSlot).toBeNull();
      expect(state.selectedFormat).toBeNull();
      expect(state.syncQueue).toEqual([]);
    });
  });

  describe('setOffline', () => {
    it('should update isOffline state', () => {
      useUIStore.getState().setOffline(true);
      expect(useUIStore.getState().isOffline).toBe(true);

      useUIStore.getState().setOffline(false);
      expect(useUIStore.getState().isOffline).toBe(false);
    });
  });

  describe('setActiveSlot', () => {
    it('should set active team slot', () => {
      useUIStore.getState().setActiveSlot(3);
      expect(useUIStore.getState().activeTeamSlot).toBe(3);
    });

    it('should clear active team slot with null', () => {
      useUIStore.getState().setActiveSlot(3);
      useUIStore.getState().setActiveSlot(null);
      expect(useUIStore.getState().activeTeamSlot).toBeNull();
    });
  });

  describe('setFormat', () => {
    it('should set the selected competitive format', () => {
      useUIStore.getState().setFormat('vgc');
      expect(useUIStore.getState().selectedFormat).toBe('vgc');

      useUIStore.getState().setFormat('smogon_ou');
      expect(useUIStore.getState().selectedFormat).toBe('smogon_ou');
    });
  });

  describe('enqueueSync', () => {
    it('should add a mutation to the end of the queue', () => {
      const mutation: SyncMutation = {
        id: 'mut-1',
        type: 'create',
        teamId: 'team-1',
        payload: { name: 'My Team' },
        timestamp: Date.now(),
      };

      useUIStore.getState().enqueueSync(mutation);
      expect(useUIStore.getState().syncQueue).toHaveLength(1);
      expect(useUIStore.getState().syncQueue[0]).toEqual(mutation);
    });

    it('should preserve FIFO order', () => {
      const mutation1: SyncMutation = {
        id: 'mut-1',
        type: 'create',
        teamId: 'team-1',
        payload: {},
        timestamp: 1000,
      };
      const mutation2: SyncMutation = {
        id: 'mut-2',
        type: 'update',
        teamId: 'team-2',
        payload: {},
        timestamp: 2000,
      };

      useUIStore.getState().enqueueSync(mutation1);
      useUIStore.getState().enqueueSync(mutation2);

      const queue = useUIStore.getState().syncQueue;
      expect(queue).toHaveLength(2);
      expect(queue[0].id).toBe('mut-1');
      expect(queue[1].id).toBe('mut-2');
    });
  });

  describe('dequeueSync', () => {
    it('should return and remove the first item from the queue', () => {
      const mutation1: SyncMutation = {
        id: 'mut-1',
        type: 'create',
        teamId: 'team-1',
        payload: {},
        timestamp: 1000,
      };
      const mutation2: SyncMutation = {
        id: 'mut-2',
        type: 'update',
        teamId: 'team-2',
        payload: {},
        timestamp: 2000,
      };

      useUIStore.setState({ syncQueue: [mutation1, mutation2] });

      const dequeued = useUIStore.getState().dequeueSync();
      expect(dequeued).toEqual(mutation1);
      expect(useUIStore.getState().syncQueue).toHaveLength(1);
      expect(useUIStore.getState().syncQueue[0].id).toBe('mut-2');
    });

    it('should return undefined when queue is empty', () => {
      const dequeued = useUIStore.getState().dequeueSync();
      expect(dequeued).toBeUndefined();
    });
  });

  describe('clearSyncQueue', () => {
    it('should remove all items from the queue', () => {
      useUIStore.setState({
        syncQueue: [
          { id: 'mut-1', type: 'create', teamId: 't1', payload: {}, timestamp: 1000 },
          { id: 'mut-2', type: 'update', teamId: 't2', payload: {}, timestamp: 2000 },
        ],
      });

      useUIStore.getState().clearSyncQueue();
      expect(useUIStore.getState().syncQueue).toEqual([]);
    });
  });
});
