import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  Modal,
  StyleSheet,
} from 'react-native';

import { AIDisabledMessage } from '@/components/AIDisabledMessage';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';

// --- Types ---

interface BattleSession {
  id: string;
  team_id: string | null;
  team_name: string | null;
  started_at: string;
  ended_at: string | null;
  is_active: boolean;
}

interface SavedTeam {
  id: string;
  name: string;
  format: string;
}

// --- API ---

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

async function fetchBattleSessions(token: string): Promise<BattleSession[]> {
  const response = await fetch(`${API_BASE}/api/ai/battle-assistant?list=true`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error('Failed to load battle sessions');
  }
  return response.json();
}

async function fetchSavedTeams(token: string): Promise<SavedTeam[]> {
  const response = await fetch(`${API_BASE}/api/teams`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error('Failed to load teams');
  }
  return response.json();
}

async function createBattleSession(token: string, teamId: string): Promise<{ id: string }> {
  const response = await fetch(`${API_BASE}/api/ai/battle-assistant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ teamId, message: '', newSession: true }),
  });
  if (!response.ok) {
    throw new Error('Failed to create battle session');
  }
  return response.json();
}

// --- Component ---

export default function BattleSessionListScreen() {
  const router = useRouter();
  const isOffline = useUIStore((state) => state.isOffline);
  const session = useAuthStore((state) => state.session);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const sessionsQuery = useQuery<BattleSession[]>({
    queryKey: ['battle-sessions'],
    queryFn: () => fetchBattleSessions(session?.access_token ?? ''),
    enabled: !!session?.access_token && !isOffline,
  });

  const teamsQuery = useQuery<SavedTeam[]>({
    queryKey: ['saved-teams'],
    queryFn: () => fetchSavedTeams(session?.access_token ?? ''),
    enabled: !!session?.access_token && !isOffline,
  });

  const handleNewSession = useCallback(() => {
    setShowTeamModal(true);
  }, []);

  const handleTeamSelect = useCallback(
    async (teamId: string) => {
      setShowTeamModal(false);
      setIsCreating(true);
      try {
        const result = await createBattleSession(session?.access_token ?? '', teamId);
        router.push(`/battle/${result.id}`);
      } catch {
        // Fall back to navigating with the team ID as a param
        router.push(`/battle/new?teamId=${teamId}`);
      } finally {
        setIsCreating(false);
      }
    },
    [session, router],
  );

  const handleSessionPress = useCallback(
    (id: string) => {
      router.push(`/battle/${id}`);
    },
    [router],
  );

  if (isOffline) {
    return <AIDisabledMessage />;
  }

  const savedTeams = teamsQuery.data ?? [];
  const hasNoTeams = teamsQuery.isSuccess && savedTeams.length === 0;

  const renderSession = ({ item }: { item: BattleSession }) => {
    const date = new Date(item.started_at).toLocaleDateString();
    const statusLabel = item.is_active ? 'Active' : 'Ended';

    return (
      <Pressable
        onPress={() => handleSessionPress(item.id)}
        style={styles.sessionItem}
        accessibilityRole="button"
        accessibilityLabel={`Battle session from ${date}, ${statusLabel}${item.team_name ? `, team: ${item.team_name}` : ''}`}
      >
        <View style={styles.sessionInfo}>
          <View style={styles.sessionRow}>
            <Text style={styles.sessionTeam}>{item.team_name ?? 'Unknown Team'}</Text>
            <View
              style={[
                styles.statusBadge,
                item.is_active ? styles.statusActive : styles.statusEnded,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  item.is_active ? styles.statusActiveText : styles.statusEndedText,
                ]}
              >
                {statusLabel}
              </Text>
            </View>
          </View>
          <Text style={styles.sessionDate}>{date}</Text>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Battle Assistant</Text>
        <Pressable
          onPress={handleNewSession}
          style={styles.newButton}
          disabled={isCreating}
          accessibilityRole="button"
          accessibilityLabel="Start new battle session"
        >
          {isCreating ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.newButtonText}>+ New Session</Text>
          )}
        </Pressable>
      </View>

      {/* Session list */}
      {sessionsQuery.isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#EF4444" />
          <Text style={styles.loadingText}>Loading battle sessions...</Text>
        </View>
      ) : sessionsQuery.isError ? (
        <View style={styles.errorContainer} accessibilityRole="alert">
          <Text style={styles.errorText}>Failed to load battle sessions.</Text>
          <Pressable
            onPress={() => sessionsQuery.refetch()}
            style={styles.retryButton}
            accessibilityRole="button"
            accessibilityLabel="Retry loading sessions"
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={sessionsQuery.data ?? []}
          renderItem={renderSession}
          keyExtractor={(item) => item.id}
          contentContainerStyle={
            (sessionsQuery.data ?? []).length === 0 ? styles.emptyListContainer : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>⚔️</Text>
              <Text style={styles.emptyText}>No battle sessions yet</Text>
              <Text style={styles.emptySubtext}>
                Start a new battle session to get real-time AI strategy advice during your
                competitive matches.
              </Text>
            </View>
          }
          accessibilityRole="list"
          accessibilityLabel="Battle sessions"
        />
      )}

      {/* Team selection modal */}
      <Modal
        visible={showTeamModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTeamModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowTeamModal(false)}
          accessibilityRole="button"
          accessibilityLabel="Close team selection"
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <Text style={styles.modalTitle}>Select a Team</Text>
            <Text style={styles.modalSubtitle}>Choose a saved team for this battle session</Text>

            {teamsQuery.isLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="small" color="#EF4444" />
                <Text style={styles.modalLoadingText}>Loading teams...</Text>
              </View>
            ) : hasNoTeams ? (
              <View style={styles.noTeamsContainer}>
                <Text style={styles.noTeamsIcon}>📋</Text>
                <Text style={styles.noTeamsText}>You don't have any saved teams yet.</Text>
                <Text style={styles.noTeamsSubtext}>
                  Build a team first using the Team Builder, then come back to start a battle
                  session.
                </Text>
                <Pressable
                  onPress={() => {
                    setShowTeamModal(false);
                    router.push('/team-builder');
                  }}
                  style={styles.goToTeamBuilderButton}
                  accessibilityRole="button"
                  accessibilityLabel="Go to Team Builder"
                >
                  <Text style={styles.goToTeamBuilderText}>Go to Team Builder</Text>
                </Pressable>
              </View>
            ) : (
              <FlatList
                data={savedTeams}
                keyExtractor={(item) => item.id}
                style={styles.teamList}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => handleTeamSelect(item.id)}
                    style={styles.teamOption}
                    accessibilityRole="button"
                    accessibilityLabel={`Select team: ${item.name} (${item.format})`}
                  >
                    <Text style={styles.teamName}>{item.name}</Text>
                    <Text style={styles.teamFormat}>{item.format}</Text>
                  </Pressable>
                )}
              />
            )}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111',
  },
  newButton: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 140,
    alignItems: 'center',
  },
  newButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
  },
  errorText: {
    fontSize: 16,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyListContainer: {
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    gap: 8,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
  sessionItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  sessionInfo: {
    gap: 4,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sessionTeam: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222',
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  statusActive: {
    backgroundColor: '#dcfce7',
  },
  statusEnded: {
    backgroundColor: '#f3f4f6',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusActiveText: {
    color: '#16a34a',
  },
  statusEndedText: {
    color: '#6b7280',
  },
  sessionDate: {
    fontSize: 13,
    color: '#888',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    maxHeight: '70%',
    gap: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111',
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalLoading: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  modalLoadingText: {
    fontSize: 14,
    color: '#666',
  },
  noTeamsContainer: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  noTeamsIcon: {
    fontSize: 36,
    marginBottom: 4,
  },
  noTeamsText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    textAlign: 'center',
  },
  noTeamsSubtext: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 280,
  },
  goToTeamBuilderButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 8,
  },
  goToTeamBuilderText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  teamList: {
    maxHeight: 300,
  },
  teamOption: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  teamName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 4,
  },
  teamFormat: {
    fontSize: 13,
    color: '#64748b',
    textTransform: 'uppercase',
  },
});
