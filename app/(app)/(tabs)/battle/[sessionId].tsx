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
import { BattleStatePanel } from '@/components/BattleStatePanel';
import { ResponsiveLayout } from '@/components/ResponsiveLayout';
import { useBreakpoint } from '@/hooks/useBreakpoint';
import { useAuthStore } from '@/stores/authStore';
import { useUIStore } from '@/stores/uiStore';
import type { BattleState, FieldConditions } from '@/types/battle';

// --- Types ---

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

// --- Constants ---

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? '';
const RESPONSE_TIMEOUT_MS = 10_000;

const EMPTY_FIELD_CONDITIONS: FieldConditions = {
  weather: 'none',
  terrain: 'none',
  hazards: { userSide: [], opponentSide: [] },
  screens: { userSide: [], opponentSide: [] },
  speedModifiers: [],
};

const EMPTY_BATTLE_STATE: BattleState = {
  userTeam: [],
  opponentRevealed: [],
  fieldConditions: EMPTY_FIELD_CONDITIONS,
  activeUserPokemon: null,
  activeOpponentPokemon: null,
};

// --- Chat Panel Component ---

function BattleChat({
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
        accessibilityLabel={`${isUser ? 'You' : 'AI'}: ${item.content || 'thinking...'}`}
      >
        <Text style={[styles.messageText, isUser ? styles.userText : styles.assistantText]}>
          {item.content || (item.isStreaming ? '' : '')}
        </Text>
        {item.isStreaming && !item.content ? (
          <View style={styles.thinkingIndicator}>
            <ActivityIndicator size="small" color="#EF4444" />
            <Text style={styles.thinkingText}>AI is thinking...</Text>
          </View>
        ) : null}
        {item.isStreaming && !!item.content ? (
          <View style={styles.streamingDot}>
            <ActivityIndicator size="small" color="#EF4444" />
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
            <Text style={styles.welcomeIcon}>⚔️</Text>
            <Text style={styles.welcomeTitle}>Battle Assistant</Text>
            <Text style={styles.welcomeText}>
              Describe what's happening in your battle and I'll give you optimal move suggestions,
              switch recommendations, and predictions.
            </Text>
          </View>
        }
        onContentSizeChange={scrollToBottom}
        accessibilityRole="list"
        accessibilityLabel="Battle chat messages"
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
          placeholder="Describe a battle event..."
          placeholderTextColor="#9ca3af"
          multiline
          maxLength={500}
          editable={!isStreaming}
          onSubmitEditing={onSend}
          returnKeyType="send"
          accessibilityLabel="Battle message input"
          accessibilityHint="Type a battle event to get AI strategy advice"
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

export default function BattleChatScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const isOffline = useUIStore((state) => state.isOffline);
  const session = useAuthStore((state) => state.session);
  const { isMobile } = useBreakpoint(768);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [showBattleState, setShowBattleState] = useState(false);

  // Battle state (updated by AI responses or user input in future tasks)
  const [battleState, setBattleState] = useState<BattleState>(EMPTY_BATTLE_STATE);

  const abortControllerRef = useRef<AbortController | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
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

      // Start timeout — if no content arrives within 10s, show timeout error
      let receivedContent = false;
      timeoutRef.current = setTimeout(() => {
        if (!receivedContent) {
          abortControllerRef.current?.abort();
          setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessageId));
          setError('The request timed out. The AI service may be busy — please try again.');
          setLastFailedMessage(text.trim());
          setIsStreaming(false);
        }
      }, RESPONSE_TIMEOUT_MS);

      try {
        abortControllerRef.current = new AbortController();
        const response = await fetch(`${API_BASE}/api/ai/battle-assistant`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token ?? ''}`,
          },
          body: JSON.stringify({
            message: text.trim(),
            sessionId: sessionId === 'new' ? undefined : sessionId,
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
                  if (!receivedContent) {
                    receivedContent = true;
                    if (timeoutRef.current) {
                      clearTimeout(timeoutRef.current);
                      timeoutRef.current = null;
                    }
                  }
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
                  if (!receivedContent) {
                    receivedContent = true;
                    if (timeoutRef.current) {
                      clearTimeout(timeoutRef.current);
                      timeoutRef.current = null;
                    }
                  }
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

        // Clear timeout on error
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }

        // Remove the empty streaming placeholder on error
        setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessageId));
        setError(
          (err as Error).message || 'AI service is temporarily unavailable. Please try again.',
        );
        setLastFailedMessage(text.trim());
      } finally {
        setIsStreaming(false);
        abortControllerRef.current = null;
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
      }
    },
    [isStreaming, session, sessionId],
  );

  const handleSend = useCallback(() => {
    sendMessage(inputText);
  }, [inputText, sendMessage]);

  const handleRetry = useCallback(() => {
    if (lastFailedMessage) {
      sendMessage(lastFailedMessage);
    }
  }, [lastFailedMessage, sendMessage]);

  if (isOffline) {
    return <AIDisabledMessage />;
  }

  // Chat content (used in both layouts)
  const chatContent = (
    <BattleChat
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

  // Battle state sidebar content
  const battleStateContent = <BattleStatePanel battleState={battleState} />;

  return (
    <View style={styles.screenContainer}>
      <ResponsiveLayout
        desktopLayout="chat-sidebar"
        masterContent={chatContent}
        detailContent={battleStateContent}
        sidebarMinWidth={320}
      />

      {/* Mobile: Floating button to show battle state */}
      {isMobile ? (
        <>
          <Pressable
            style={styles.floatingButton}
            onPress={() => setShowBattleState(true)}
            accessibilityRole="button"
            accessibilityLabel="View battle state"
            accessibilityHint="Opens the battle state panel"
          >
            <Text style={styles.floatingButtonText}>📊</Text>
          </Pressable>

          {/* Mobile: Battle state modal overlay (bottom sheet style) */}
          <Modal
            visible={showBattleState}
            animationType="slide"
            transparent
            onRequestClose={() => setShowBattleState(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Battle State</Text>
                  <Pressable
                    onPress={() => setShowBattleState(false)}
                    style={styles.modalCloseButton}
                    accessibilityRole="button"
                    accessibilityLabel="Close battle state"
                  >
                    <Text style={styles.modalCloseText}>✕</Text>
                  </Pressable>
                </View>
                <ScrollView style={styles.modalBody}>
                  <BattleStatePanel battleState={battleState} />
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
    backgroundColor: '#EF4444',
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
  thinkingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  thinkingText: {
    fontSize: 12,
    color: '#EF4444',
    fontStyle: 'italic',
  },
  streamingDot: {
    marginTop: 4,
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
    backgroundColor: '#EF4444',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 60,
  },
  sendButtonDisabled: {
    backgroundColor: '#fca5a5',
  },
  sendButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  // Mobile floating button
  floatingButton: {
    position: 'absolute',
    bottom: 80,
    right: 16,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EF4444',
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
