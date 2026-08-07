import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock react-native components
vi.mock('react-native', () => ({
  FlatList: 'FlatList',
  Pressable: 'Pressable',
  Text: 'Text',
  TextInput: 'TextInput',
  View: 'View',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

// Store mock state/ref values to control them in tests
let mockInputText = '';
let mockSetInputText = vi.fn();
const mockScrollToEnd = vi.fn();

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
    useState: (initial: unknown) => {
      if (initial === '') {
        return [mockInputText, mockSetInputText];
      }
      return [initial, vi.fn()];
    },
    useRef: () => ({ current: { scrollToEnd: mockScrollToEnd } }),
    useCallback: (fn: Function) => fn,
  };
});

import React from 'react';

import type { ChatMessage, ChatViewProps } from '../../components/ChatView';
import { ChatView } from '../../components/ChatView';

function makeMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 'msg-1',
    role: 'assistant',
    content: 'Hello!',
    timestamp: new Date('2024-01-01T00:00:00Z'),
    ...overrides,
  };
}

function defaultProps(overrides: Partial<ChatViewProps> = {}): ChatViewProps {
  return {
    messages: [],
    onSendMessage: vi.fn(),
    onActionButton: vi.fn(),
    isLoading: false,
    ...overrides,
  };
}

/**
 * Helper: renderItem returns a React element wrapping MessageBubble.
 * To inspect the actual tree, we invoke the element's type (the component function)
 * with its props.
 */
function invokeRenderItem(result: any, item: ChatMessage) {
  const flatList = result.props.children[0];
  const element = flatList.props.renderItem({ item });
  // element is <MessageBubble ... /> — call the function to get actual render output
  return element.type(element.props);
}

/**
 * Helper: find the ActionButtons element in the rendered MessageBubble output
 * and invoke it to get its render tree.
 */
function getActionRow(rendered: any): any {
  const children = rendered.props.children;
  if (!Array.isArray(children)) return null;
  // The second child could be a React element (ActionButtons component) or false/null
  const actionElement = children[1];
  if (!actionElement || typeof actionElement !== 'object') return null;
  // If it's a React element wrapping ActionButtons, invoke the component function
  if (typeof actionElement.type === 'function') {
    return actionElement.type(actionElement.props);
  }
  return actionElement;
}

describe('ChatView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInputText = '';
    mockSetInputText = vi.fn();
  });

  describe('rendering', () => {
    it('renders without crashing with empty messages', () => {
      const result = ChatView(defaultProps());
      expect(result).not.toBeNull();
    });

    it('passes messages to FlatList data prop', () => {
      const messages = [
        makeMessage({ id: 'msg-1', content: 'Hi' }),
        makeMessage({ id: 'msg-2', role: 'user', content: 'Hello' }),
      ];

      const result = ChatView(defaultProps({ messages }));
      const flatList = result.props.children[0];
      expect(flatList.props.data).toBe(messages);
    });

    it('renders input field with custom placeholder', () => {
      const result = ChatView(defaultProps({ placeholder: 'Ask a question...' }));
      const inputRow = result.props.children[1];
      const textInput = inputRow.props.children[0];
      expect(textInput.props.placeholder).toBe('Ask a question...');
    });

    it('uses default placeholder when not specified', () => {
      const result = ChatView(defaultProps());
      const inputRow = result.props.children[1];
      const textInput = inputRow.props.children[0];
      expect(textInput.props.placeholder).toBe('Type a message...');
    });

    it('disables input when isLoading is true', () => {
      const result = ChatView(defaultProps({ isLoading: true }));
      const inputRow = result.props.children[1];
      const textInput = inputRow.props.children[0];
      expect(textInput.props.editable).toBe(false);
    });

    it('enables input when isLoading is false', () => {
      const result = ChatView(defaultProps({ isLoading: false }));
      const inputRow = result.props.children[1];
      const textInput = inputRow.props.children[0];
      expect(textInput.props.editable).toBe(true);
    });

    it('disables send button when isLoading is true', () => {
      const result = ChatView(defaultProps({ isLoading: true }));
      const inputRow = result.props.children[1];
      const sendButton = inputRow.props.children[1];
      expect(sendButton.props.disabled).toBe(true);
    });

    it('disables send button when input is empty', () => {
      mockInputText = '';
      const result = ChatView(defaultProps());
      const inputRow = result.props.children[1];
      const sendButton = inputRow.props.children[1];
      expect(sendButton.props.disabled).toBe(true);
    });
  });

  describe('keyExtractor', () => {
    it('uses message id as key', () => {
      const messages = [makeMessage({ id: 'unique-id-123' })];
      const result = ChatView(defaultProps({ messages }));
      const flatList = result.props.children[0];
      const key = flatList.props.keyExtractor(messages[0]);
      expect(key).toBe('unique-id-123');
    });
  });

  describe('renderItem', () => {
    it('renders user messages aligned to the right', () => {
      const messages = [makeMessage({ id: 'u1', role: 'user', content: 'Hi' })];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      const rowStyles = rendered.props.style;
      const hasRightAlignment = Array.isArray(rowStyles)
        ? rowStyles.some((s: Record<string, unknown>) => s && s.alignSelf === 'flex-end')
        : rowStyles?.alignSelf === 'flex-end';
      expect(hasRightAlignment).toBe(true);
    });

    it('renders assistant messages aligned to the left', () => {
      const messages = [makeMessage({ id: 'a1', role: 'assistant', content: 'Hi' })];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      const rowStyles = rendered.props.style;
      const hasLeftAlignment = Array.isArray(rowStyles)
        ? rowStyles.some((s: Record<string, unknown>) => s && s.alignSelf === 'flex-start')
        : rowStyles?.alignSelf === 'flex-start';
      expect(hasLeftAlignment).toBe(true);
    });

    it('renders streaming indicator for streaming messages', () => {
      const messages = [makeMessage({ id: 's1', isStreaming: true, content: 'Loading' })];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      // rendered is the top-level View (messageRow). Its children: [bubble, actionRow?]
      const children = rendered.props.children;
      const bubble = Array.isArray(children) ? children[0] : children;
      const bubbleChildren = bubble.props.children;
      // Second child of bubble is the StreamingIndicator element
      const streamingElement = Array.isArray(bubbleChildren) ? bubbleChildren[1] : null;
      expect(streamingElement).not.toBeNull();
      // StreamingIndicator is a function component element — invoke it to get its output
      const streamingRendered =
        typeof streamingElement.type === 'function'
          ? streamingElement.type(streamingElement.props)
          : streamingElement;
      expect(streamingRendered.props.accessibilityLabel).toBe('Assistant is typing');
    });

    it('does not render streaming indicator for non-streaming messages', () => {
      const messages = [makeMessage({ id: 'n1', isStreaming: false, content: 'Done' })];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      const children = rendered.props.children;
      const bubble = Array.isArray(children) ? children[0] : children;
      const bubbleChildren = bubble.props.children;
      const streamingIndicator = Array.isArray(bubbleChildren) ? bubbleChildren[1] : null;
      expect(streamingIndicator).toBeFalsy();
    });

    it('renders action buttons for assistant messages with actionButtons', () => {
      const messages = [
        makeMessage({
          id: 'ab1',
          role: 'assistant',
          actionButtons: [
            { label: 'Add to Team', action: 'add_to_team', context: { pokemonId: 25 } },
            { label: 'Why?', action: 'explain', context: {} },
          ],
        }),
      ];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      const actionRow = getActionRow(rendered);
      expect(actionRow).not.toBeFalsy();
      expect(actionRow.props.accessibilityRole).toBe('toolbar');
      expect(actionRow.props.children).toHaveLength(2);
    });

    it('does not render action buttons for user messages', () => {
      const messages = [
        makeMessage({
          id: 'u2',
          role: 'user',
          content: 'test',
          actionButtons: [{ label: 'Add to Team', action: 'add_to_team', context: {} }],
        }),
      ];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      const actionRow = getActionRow(rendered);
      expect(actionRow).toBeFalsy();
    });
  });

  describe('send message', () => {
    it('calls onSendMessage with trimmed text on send', () => {
      const onSendMessage = vi.fn();
      mockInputText = '  Hello world  ';
      const result = ChatView(defaultProps({ onSendMessage }));
      const inputRow = result.props.children[1];
      const sendButton = inputRow.props.children[1];
      sendButton.props.onPress();
      expect(onSendMessage).toHaveBeenCalledWith('Hello world');
    });

    it('does not call onSendMessage when input is empty', () => {
      const onSendMessage = vi.fn();
      mockInputText = '   ';
      const result = ChatView(defaultProps({ onSendMessage }));
      const inputRow = result.props.children[1];
      const sendButton = inputRow.props.children[1];
      sendButton.props.onPress();
      expect(onSendMessage).not.toHaveBeenCalled();
    });

    it('clears input after successful send', () => {
      mockInputText = 'test message';
      const result = ChatView(defaultProps({ onSendMessage: vi.fn() }));
      const inputRow = result.props.children[1];
      const sendButton = inputRow.props.children[1];
      sendButton.props.onPress();
      expect(mockSetInputText).toHaveBeenCalledWith('');
    });
  });

  describe('action button callbacks', () => {
    it('calls onActionButton with correct action and context when pressed', () => {
      const onActionButton = vi.fn();
      const messages = [
        makeMessage({
          id: 'cb1',
          role: 'assistant',
          actionButtons: [
            { label: 'Show Alternatives', action: 'show_alternatives', context: { format: 'vgc' } },
          ],
        }),
      ];
      const result = ChatView(defaultProps({ messages, onActionButton }));
      const rendered = invokeRenderItem(result, messages[0]);
      const actionRow = getActionRow(rendered);
      const button = actionRow.props.children[0];
      button.props.onPress();
      expect(onActionButton).toHaveBeenCalledWith('show_alternatives', { format: 'vgc' });
    });
  });

  describe('accessibility', () => {
    it('FlatList has list role and label', () => {
      const result = ChatView(defaultProps());
      const flatList = result.props.children[0];
      expect(flatList.props.accessibilityRole).toBe('list');
      expect(flatList.props.accessibilityLabel).toBe('Chat messages');
    });

    it('send button has button role and label', () => {
      const result = ChatView(defaultProps());
      const inputRow = result.props.children[1];
      const sendButton = inputRow.props.children[1];
      expect(sendButton.props.accessibilityRole).toBe('button');
      expect(sendButton.props.accessibilityLabel).toBe('Send message');
    });

    it('text input has accessibility label and hint', () => {
      const result = ChatView(defaultProps());
      const inputRow = result.props.children[1];
      const textInput = inputRow.props.children[0];
      expect(textInput.props.accessibilityLabel).toBe('Message input');
      expect(textInput.props.accessibilityHint).toBe('Type your message and press send');
    });

    it('action buttons have accessibility role and label', () => {
      const messages = [
        makeMessage({
          id: 'acc1',
          role: 'assistant',
          actionButtons: [{ label: 'Why?', action: 'explain', context: {} }],
        }),
      ];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      const actionRow = getActionRow(rendered);
      const button = actionRow.props.children[0];
      expect(button.props.accessibilityRole).toBe('button');
      expect(button.props.accessibilityLabel).toBe('Why?');
    });

    it('message bubbles have accessibility role and label', () => {
      const messages = [makeMessage({ id: 'acc2', role: 'user', content: 'Hi there' })];
      const result = ChatView(defaultProps({ messages }));
      const rendered = invokeRenderItem(result, messages[0]);
      expect(rendered.props.accessibilityRole).toBe('text');
      expect(rendered.props.accessibilityLabel).toBe('user message: Hi there');
    });
  });

  describe('auto-scroll', () => {
    it('scrolls to end when content size changes', () => {
      const result = ChatView(defaultProps());
      const flatList = result.props.children[0];
      flatList.props.onContentSizeChange();
      expect(mockScrollToEnd).toHaveBeenCalledWith({ animated: true });
    });
  });
});
