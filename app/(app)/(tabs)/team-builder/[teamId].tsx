import { useLocalSearchParams } from 'expo-router';
import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Modal,
  ScrollView,
} from 'react-native';

import { AIDisabledMessage } from '@/components/AIDisabledMessage';
import { ResponsiveLayout } from '@/components/ResponsiveLayout';
import type { TeamSlot } from '@/components/SlotGrid';
import { TeamCard, TeamCardProps, calculateTypeCoverage } from '@/components/TeamCard';
import type { TypeCoverageData } from '@/components/TeamCard';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import type { CompetitiveFormat } from '@/stores/uiStore';

// --- Types ---

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

// --- API ---

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

// --- Chat Panel Component ---

function TeamBuilderChat({
  messages,
  inputText,
  isStreaming,
  error,
  lastFailedMessage,
  onInputChange,
  onSend,
  onRetry,
}: {
  messages: ChatMessage[];
  inputText: string;
  isStreaming: boolean;
  error: string | null;
  lastFailedMessage: string | null;
  onInputChange: (text: string) => void;
  onSend: () => void;
  onRetry: () => void;
}) {
  const flatListRef = useRef<FlatList<ChatMessage>>(null);

  const scrollToBottom = useCallback(() => {
    if (flatListRef.current && messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages.length]);

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';
    return (
      <View
        style={[styles.messageBubble, isUser ? styles.userBubble : styles.assistantBubble]}
        accessibilityRole="text"
        accessibilityLabel={`${isUser ? 'You' : 'AI'}: ${item.content || 'typing...'}`}
      >
        <Text style={[styles.messageText, isUser ? styles.userText : styles.assistantText]}>
          {item.content || (item.isStreaming ? '' : '')}
        </Text>
        {item.isStreaming ? (
          <View style={styles.typingIndicator}>
            <ActivityIndicator size="small" color="#6366f1" />
            <Text style={styles.typingText}>AI is typing...</Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.chatContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Messages list */}
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.messagesList,
          messages.length === 0 && styles.emptyMessagesContainer,
        ]}
        ListEmptyComponent={
          <View style={styles.welcomeContainer}>
            <Text style={styles.welcomeIcon}>🏗️</Text>
            <Text style={styles.welcomeTitle}>Team Builder</Text>
            <Text style={styles.welcomeText}>
              Ask me anything about building a competitive team. I can suggest Pokémon, movesets, EV
              spreads, and help you cover weaknesses.
            </Text>
          </View>
        }
        onContentSizeChange={scrollToBottom}
        accessibilityRole="list"
        accessibilityLabel="Chat messages"
      />

      {/* Error message with retry */}
      {error ? (
        <View style={styles.errorContainer} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
          {lastFailedMessage ? (
            <Pressable
              onPress={onRetry}
              style={styles.retryButton}
              accessibilityRole="button"
              accessibilityLabel="Retry sending message"
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Input area */}
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          value={inputText}
          onChangeText={onInputChange}
          placeholder="Ask about team building..."
          placeholderTextColor="#9ca3af"
          multiline
          maxLength={2000}
          editable={!isStreaming}
          onSubmitEditing={onSend}
          returnKeyType="send"
          accessibilityLabel="Message input"
          accessibilityHint="Type a message to send to the AI team builder"
        />
        <Pressable
          onPress={onSend}
          disabled={!inputText.trim() || isStreaming}
          style={[
            styles.sendButton,
            (!inputText.trim() || isStreaming) && styles.sendButtonDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          accessibilityState={{ disabled: !inputText.trim() || isStreaming }}
        >
          {isStreaming ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.sendButtonText}>Send</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

// --- Main Screen Component ---

export default function TeamBuilderChatScreen() {
  const { teamId } = useLocalSearchParams<{ teamId: string }>();
  const isOffline = useUIStore((state) => state.isOffline);
  const session = useAuthStore((state) => state.session);
  const selectedFormat = useUIStore((state) => state.selectedFormat);
  const { isMobile } = useBreakpoint(768);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [showTeamCard, setShowTeamCard] = useState(false);

  // Team state (will be populated by AI suggestions and user interactions)
  const [teamSlots, setTeamSlots] = useState<TeamSlot[]>(
    Array.from({ length: 6 }, (_, i) => ({ position: i + 1, pokemon: null })),
  );

  const abortControllerRef = useRef<AbortController | null>(null);

  // Compute type coverage from current team
  const typeCoverage: TypeCoverageData = calculateTypeCoverage(teamSlots);
  const format: CompetitiveFormat = selectedFormat ?? 'casual';

  // Clean up on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isStreaming) return;

      setError(null);
      setLastFailedMessage(null);

      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: text.trim(),
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, userMessage]);
      setInputText('');
      setIsStreaming(true);

      // Create a placeholder for the assistant's response
      const assistantMessageId = `assistant-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMessageId,
          role: 'assistant',
          content: '',
          timestamp: new Date(),
          isStreaming: true,
        },
      ]);

      try {
        abortControllerRef.current = new AbortController();
        const response = await fetch(`${API_BASE}/api/ai/team-builder`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token ?? ''}`,
          },
          body: JSON.stringify({
            message: text.trim(),
            conversationId: teamId === 'new' ? undefined : teamId,
          }),
          signal: abortControllerRef.current.signal,
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.error ?? `Request failed with status ${response.status}`);
        }

        // Handle SSE streaming response
        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error('No response stream available');
        }

        const decoder = new TextDecoder();
        let accumulatedContent = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split('\n');

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') break;

              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  accumulatedContent += parsed.content;
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMessageId ? { ...msg, content: accumulatedContent } : msg,
                    ),
                  );
                }
              } catch {
                // Non-JSON line in stream, append as raw text
                if (data.trim()) {
                  accumulatedContent += data;
                  setMessages((prev) =>
                    prev.map((msg) =>
                      msg.id === assistantMessageId ? { ...msg, content: accumulatedContent } : msg,
                    ),
                  );
                }
              }
            }
          }
        }

        // Finalize the streaming message
        setMessages((prev) =>
          prev.map((msg) => (msg.id === assistantMessageId ? { ...msg, isStreaming: false } : msg)),
        );
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;

        // Remove the empty streaming placeholder on error
        setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessageId));
        setError(
          (err as Error).message || 'AI service is temporarily unavailable. Please try again.',
        );
        setLastFailedMessage(text.trim());
      } finally {
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
    },
    [isStreaming, session, teamId],
  );

  const handleSend = useCallback(() => {
    sendMessage(inputText);
  }, [inputText, sendMessage]);

  const handleRetry = useCallback(() => {
    if (lastFailedMessage) {
      sendMessage(lastFailedMessage);
    }
  }, [lastFailedMessage, sendMessage]);

  const handleSlotTap = useCallback((_position: number) => {
    // Slot tap handling — opens search or edit depending on slot state
    // Full implementation in task 15.4/15.5
  }, []);

  if (isOffline) {
    return <AIDisabledMessage />;
  }

  // Chat content (used in both layouts)
  const chatContent = (
    <TeamBuilderChat
      messages={messages}
      inputText={inputText}
      isStreaming={isStreaming}
      error={error}
      lastFailedMessage={lastFailedMessage}
      onInputChange={setInputText}
      onSend={handleSend}
      onRetry={handleRetry}
    />
  );

  // TeamCard sidebar content (desktop: always visible; mobile: shown via modal)
  const teamCardContent = (
    <View style={styles.sidebarContainer}>
      <TeamCard
        slots={teamSlots}
        onSlotTap={handleSlotTap}
        typeCoverage={typeCoverage}
        format={format}
        editable
      />
    </View>
  );

  return (
    <View style={styles.screenContainer}>
      <ResponsiveLayout
        desktopLayout="chat-sidebar"
        masterContent={chatContent}
        detailContent={teamCardContent}
        sidebarMinWidth={320}
      />

      {/* Mobile: Floating button to show team card */}
      {isMobile ? (
        <>
          <Pressable
            style={styles.floatingButton}
            onPress={() => setShowTeamCard(true)}
            accessibilityRole="button"
            accessibilityLabel="View team"
            accessibilityHint="Opens the team card overlay"
          >
            <Text style={styles.floatingButtonText}>👥</Text>
          </Pressable>

          {/* Mobile: Team card modal overlay (bottom sheet style) */}
          <Modal
            visible={showTeamCard}
            animationType="slide"
            transparent
            onRequestClose={() => setShowTeamCard(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Your Team</Text>
                  <Pressable
                    onPress={() => setShowTeamCard(false)}
                    style={styles.modalCloseButton}
                    accessibilityRole="button"
                    accessibilityLabel="Close team card"
                  >
                    <Text style={styles.modalCloseText}>✕</Text>
                  </Pressable>
                </View>
                <ScrollView style={styles.modalBody}>
                  <TeamCard
                    slots={teamSlots}
                    onSlotTap={handleSlotTap}
                    typeCoverage={typeCoverage}
                    format={format}
                    editable
                  />
                </ScrollView>
              </View>
            </View>
          </Modal>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  chatContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  messagesList: {
    padding: 16,
    gap: 12,
  },
  emptyMessagesContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  welcomeContainer: {
    alignItems: 'center',
    padding: 32,
    gap: 8,
  },
  welcomeIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  welcomeTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111',
  },
  welcomeText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 300,
  },
  messageBubble: {
    maxWidth: '80%',
    borderRadius: 16,
    padding: 12,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#3B82F6',
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#f1f5f9',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
  },
  userText: {
    color: '#fff',
  },
  assistantText: {
    color: '#1e293b',
  },
  typingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  typingText: {
    fontSize: 12,
    color: '#6366f1',
    fontStyle: 'italic',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fef2f2',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#fecaca',
  },
  errorText: {
    fontSize: 13,
    color: '#DC2626',
    flex: 1,
  },
  retryButton: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
    marginLeft: 12,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    backgroundColor: '#fafafa',
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 120,
    backgroundColor: '#fff',
    color: '#111',
  },
  sendButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 60,
  },
  sendButtonDisabled: {
    backgroundColor: '#93c5fd',
  },
  sendButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  // Sidebar styles
  sidebarContainer: {
    flex: 1,
    backgroundColor: '#f9fafb',
    borderLeftWidth: 1,
    borderLeftColor: '#e5e7eb',
  },
  // Mobile floating button
  floatingButton: {
    position: 'absolute',
    bottom: 80,
    right: 16,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#6366f1',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  floatingButtonText: {
    fontSize: 22,
  },
  // Mobile modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    minHeight: '40%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  modalCloseButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseText: {
    fontSize: 16,
    color: '#6b7280',
    fontWeight: '600',
  },
  modalBody: {
    padding: 16,
  },
});
