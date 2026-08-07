import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type CompetitiveFormat = 'vgc' | 'smogon_ou' | 'battle_stadium' | 'casual';

export interface SyncMutation {
  id: string;
  type: 'create' | 'update' | 'delete';
  teamId: string;
  payload: Record<string, unknown>;
  timestamp: number; // Unix timestamp in ms
}

export interface UIStore {
  isOffline: boolean;
  activeTeamSlot: number | null;
  selectedFormat: CompetitiveFormat | null;
  syncQueue: SyncMutation[];
  setOffline: (offline: boolean) => void;
  setActiveSlot: (slot: number | null) => void;
  setFormat: (format: CompetitiveFormat) => void;
  enqueueSync: (mutation: SyncMutation) => void;
  dequeueSync: () => SyncMutation | undefined;
  clearSyncQueue: () => void;
}

export const useUIStore = create(
  persist<UIStore>(
    (set, get) => ({
      isOffline: false,
      activeTeamSlot: null,
      selectedFormat: null,
      syncQueue: [],

      setOffline: (offline: boolean) => set({ isOffline: offline }),

      setActiveSlot: (slot: number | null) => set({ activeTeamSlot: slot }),

      setFormat: (format: CompetitiveFormat) => set({ selectedFormat: format }),

      enqueueSync: (mutation: SyncMutation) =>
        set((state) => ({
          syncQueue: [...state.syncQueue, mutation],
        })),

      dequeueSync: () => {
        const { syncQueue } = get();
        if (syncQueue.length === 0) return undefined;
        const [first, ...rest] = syncQueue;
        set({ syncQueue: rest });
        return first;
      },

      clearSyncQueue: () => set({ syncQueue: [] }),
    }),
    {
      name: 'ui-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) =>
        ({
          syncQueue: state.syncQueue,
          selectedFormat: state.selectedFormat,
        }) as unknown as UIStore,
    },
  ),
);
