import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

// --- Types ---

export interface TeamCardData {
  pokemonId: number;
  name: string;
  moves: string[];
  item: string;
  ability: string;
  evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  nature: string;
}

export interface ActionButtonConfig {
  label: string;
  action: string;
  context: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  teamCard?: TeamCardData;
  actionButtons?: ActionButtonConfig[];
  timestamp: Date;
  isStreaming?: boolean;
}

export interface ChatViewProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onActionButton: (action: string, context: Record<string, unknown>) => void;
  isLoading: boolean;
  placeholder?: string;
}

// --- Sub-components ---

function StreamingIndicator() {
  return (
    <Text
      style={styles.streamingDots}
      accessibilityLabel="Assistant is typing"
      accessibilityRole="text"
    >
      ...
    </Text>
  );
}

function ActionButtons({
  buttons,
  onPress,
}: {
  buttons: ActionButtonConfig[];
  onPress: (action: string, context: Record<string, unknown>) => void;
}) {
  return (
    <View style={styles.actionRow} accessibilityRole="toolbar">
      {buttons.map((btn) => (
        <Pressable
          key={btn.action}
          style={styles.actionButton}
          onPress={() => onPress(btn.action, btn.context)}
          accessibilityRole="button"
          accessibilityLabel={btn.label}
        >
          <Text style={styles.actionButtonText}>{btn.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function MessageBubble({
  message,
  onActionButton,
}: {
  message: ChatMessage;
  onActionButton: (action: string, context: Record<string, unknown>) => void;
}) {
  const isUser = message.role === 'user';
  const isSystem = message.role === 'system';

  return (
    <View
      style={[styles.messageRow, isUser ? styles.messageRowRight : styles.messageRowLeft]}
      accessibilityRole="text"
      accessibilityLabel={`${message.role} message: ${message.content}`}
    >
      <View
        style={[
          styles.messageBubble,
          isUser ? styles.userBubble : isSystem ? styles.systemBubble : styles.assistantBubble,
        ]}
      >
        <Text
          style={[
            styles.messageText,
            isUser ? styles.userMessageText : styles.assistantMessageText,
          ]}
        >
          {message.content}
        </Text>
        {message.isStreaming ? <StreamingIndicator /> : null}
      </View>
      {!isUser && message.actionButtons && message.actionButtons.length > 0 ? (
        <ActionButtons buttons={message.actionButtons} onPress={onActionButton} />
      ) : null}
    </View>
  );
}

// --- Main Component ---

/**
 * ChatView is a shared conversational UI component used by both the Team Builder
 * and Battle Assistant screens. It renders a scrollable message list with an input
 * field at the bottom. Supports streaming message indicators and inline action buttons.
 */
export function ChatView({
  messages,
  onSendMessage,
  onActionButton,
  isLoading,
  placeholder = 'Type a message...',
}: ChatViewProps) {
  const [inputText, setInputText] = useState('');
  const flatListRef = useRef<FlatList<ChatMessage>>(null);

  const handleSend = useCallback(() => {
    const trimmed = inputText.trim();
    if (trimmed.length === 0) return;
    onSendMessage(trimmed);
    setInputText('');
  }, [inputText, onSendMessage]);

  const renderItem = useCallback(
    ({ item }: { item: ChatMessage }) => (
      <MessageBubble message={item} onActionButton={onActionButton} />
    ),
    [onActionButton],
  );

  const keyExtractor = useCallback((item: ChatMessage) => item.id, []);

  return (
    <View style={styles.container} accessibilityRole="none">
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        style={styles.messageList}
        contentContainerStyle={styles.messageListContent}
        onContentSizeChange={() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }}
        accessibilityRole="list"
        accessibilityLabel="Chat messages"
      />
      <View style={styles.inputRow}>
        <TextInput
          style={styles.textInput}
          value={inputText}
          onChangeText={setInputText}
          placeholder={placeholder}
          placeholderTextColor="#9ca3af"
          editable={!isLoading}
          onSubmitEditing={handleSend}
          returnKeyType="send"
          accessibilityLabel="Message input"
          accessibilityHint="Type your message and press send"
          multiline={false}
        />
        <Pressable
          style={[
            styles.sendButton,
            (isLoading || inputText.trim().length === 0) && styles.sendButtonDisabled,
          ]}
          onPress={handleSend}
          disabled={isLoading || inputText.trim().length === 0}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          accessibilityState={{ disabled: isLoading || inputText.trim().length === 0 }}
        >
          <Text style={styles.sendButtonText}>Send</Text>
        </Pressable>
      </View>
    </View>
  );
}

// --- Styles ---

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  messageList: {
    flex: 1,
  },
  messageListContent: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  messageRow: {
    marginVertical: 4,
    maxWidth: '80%',
  },
  messageRowRight: {
    alignSelf: 'flex-end',
  },
  messageRowLeft: {
    alignSelf: 'flex-start',
  },
  messageBubble: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: {
    backgroundColor: '#3b82f6',
  },
  assistantBubble: {
    backgroundColor: '#f3f4f6',
  },
  systemBubble: {
    backgroundColor: '#fef3c7',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  userMessageText: {
    color: '#ffffff',
  },
  assistantMessageText: {
    color: '#1f2937',
  },
  streamingDots: {
    fontSize: 18,
    color: '#6b7280',
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 6,
    gap: 8,
  },
  actionButton: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#3b82f6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionButtonText: {
    fontSize: 13,
    color: '#3b82f6',
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    backgroundColor: '#ffffff',
  },
  textInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 20,
    paddingHorizontal: 16,
    fontSize: 15,
    color: '#1f2937',
    backgroundColor: '#f9fafb',
  },
  sendButton: {
    marginLeft: 8,
    backgroundColor: '#3b82f6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendButtonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 14,
  },
});
