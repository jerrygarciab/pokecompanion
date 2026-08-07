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
import type { CompetitiveFormat } from '@/stores/uiStore';
import { useUIStore } from '@/stores/uiStore';

// --- Types ---

interface Conversation {
  id: string;
  format: CompetitiveFormat;
  created_at: string;
  updated_at: string;
  messageCount: number;
}

// --- Format options for selection ---

const FORMAT_OPTIONS: { value: CompetitiveFormat; label: string; description: string }[] = [
  { value: 'vgc', label: 'VGC', description: 'Official Video Game Championships doubles format' },
  { value: 'smogon_ou', label: 'Smogon OU', description: 'Smogon OverUsed singles tier' },
  {
    value: 'battle_stadium',
    label: 'Battle Stadium',
    description: 'In-game ranked battles format',
  },
  { value: 'casual', label: 'Casual', description: 'No restrictions, just for fun' },
];

// --- API ---

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

async function fetchConversations(token: string): Promise<Conversation[]> {
  const response = await fetch(`${API_BASE}/api/teams?type=conversations`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error('Failed to load conversations');
  }
  return response.json();
}

async function createConversation(
  token: string,
  format: CompetitiveFormat,
): Promise<{ id: string }> {
  const response = await fetch(`${API_BASE}/api/ai/team-builder`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ format, message: '' }),
  });
  if (!response.ok) {
    throw new Error('Failed to create conversation');
  }
  return response.json();
}

// --- Component ---

export default function TeamBuilderScreen() {
  const router = useRouter();
  const isOffline = useUIStore((state) => state.isOffline);
  const session = useAuthStore((state) => state.session);
  const [showFormatModal, setShowFormatModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const conversationsQuery = useQuery<Conversation[]>({
    queryKey: ['team-builder-conversations'],
    queryFn: () => fetchConversations(session?.access_token ?? ''),
    enabled: !!session?.access_token && !isOffline,
  });

  const handleNewConversation = useCallback(() => {
    setShowFormatModal(true);
  }, []);

  const handleFormatSelect = useCallback(
    async (format: CompetitiveFormat) => {
      setShowFormatModal(false);
      setIsCreating(true);
      try {
        const result = await createConversation(session?.access_token ?? '', format);
        router.push(`/team-builder/${result.id}`);
      } catch {
        // Navigate to a new chat with the format stored in params
        // Even if creation fails, we'll let the chat screen handle it
        router.push(`/team-builder/new?format=${format}`);
      } finally {
        setIsCreating(false);
      }
    },
    [session, router],
  );

  const handleConversationPress = useCallback(
    (id: string) => {
      router.push(`/team-builder/${id}`);
    },
    [router],
  );

  if (isOffline) {
    return <AIDisabledMessage />;
  }

  const renderConversation = ({ item }: { item: Conversation }) => {
    const formatLabel = FORMAT_OPTIONS.find((f) => f.value === item.format)?.label ?? item.format;
    const date = new Date(item.updated_at).toLocaleDateString();

    return (
      <Pressable
        onPress={() => handleConversationPress(item.id)}
        style={styles.conversationItem}
        accessibilityRole="button"
        accessibilityLabel={`${formatLabel} conversation from ${date}`}
      >
        <View style={styles.conversationInfo}>
          <Text style={styles.conversationFormat}>{formatLabel}</Text>
          <Text style={styles.conversationDate}>{date}</Text>
        </View>
        <Text style={styles.conversationMessages}>{item.messageCount} messages</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Team Builder</Text>
        <Pressable
          onPress={handleNewConversation}
          style={styles.newButton}
          disabled={isCreating}
          accessibilityRole="button"
          accessibilityLabel="Start new conversation"
        >
          {isCreating ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.newButtonText}>+ New Conversation</Text>
          )}
        </Pressable>
      </View>

      {/* Conversation list */}
      {conversationsQuery.isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading conversations...</Text>
        </View>
      ) : conversationsQuery.isError ? (
        <View style={styles.errorContainer} accessibilityRole="alert">
          <Text style={styles.errorText}>Failed to load conversations.</Text>
          <Pressable
            onPress={() => conversationsQuery.refetch()}
            style={styles.retryButton}
            accessibilityRole="button"
            accessibilityLabel="Retry loading conversations"
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={conversationsQuery.data ?? []}
          renderItem={renderConversation}
          keyExtractor={(item) => item.id}
          contentContainerStyle={
            (conversationsQuery.data ?? []).length === 0 ? styles.emptyListContainer : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>💬</Text>
              <Text style={styles.emptyText}>No conversations yet</Text>
              <Text style={styles.emptySubtext}>
                Start a new conversation to build your competitive team with AI assistance.
              </Text>
            </View>
          }
          accessibilityRole="list"
          accessibilityLabel="Team builder conversations"
        />
      )}

      {/* Format selection modal */}
      <Modal
        visible={showFormatModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFormatModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowFormatModal(false)}
          accessibilityRole="button"
          accessibilityLabel="Close format selection"
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <Text style={styles.modalTitle}>Choose a Format</Text>
            <Text style={styles.modalSubtitle}>Select the competitive format for your team</Text>
            {FORMAT_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => handleFormatSelect(option.value)}
                style={styles.formatOption}
                accessibilityRole="button"
                accessibilityLabel={`${option.label}: ${option.description}`}
              >
                <Text style={styles.formatLabel}>{option.label}</Text>
                <Text style={styles.formatDescription}>{option.description}</Text>
              </Pressable>
            ))}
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
    backgroundColor: '#3B82F6',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 160,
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
    backgroundColor: '#3B82F6',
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
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  conversationInfo: {
    gap: 2,
  },
  conversationFormat: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222',
  },
  conversationDate: {
    fontSize: 13,
    color: '#888',
  },
  conversationMessages: {
    fontSize: 13,
    color: '#666',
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
  formatOption: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  formatLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 4,
  },
  formatDescription: {
    fontSize: 13,
    color: '#64748b',
  },
});
