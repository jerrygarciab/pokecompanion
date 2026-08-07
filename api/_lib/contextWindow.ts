/**
 * AI Context Window Builder.
 *
 * Selects the most recent N messages from a conversation history
 * to send as context to the AI model. This keeps token usage bounded
 * while preserving the most relevant recent context.
 *
 * Requirements: 4.6
 */

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

/**
 * Builds the context window for AI conversations.
 * Selects the most recent N messages from the conversation history.
 *
 * @param messages - Full conversation history
 * @param maxMessages - Maximum messages to include (default 50)
 * @returns The most recent maxMessages messages, or all if fewer
 */
export function buildContextWindow(
  messages: ChatMessage[],
  maxMessages: number = 50,
): ChatMessage[] {
  if (messages.length <= maxMessages) {
    return messages;
  }
  return messages.slice(-maxMessages);
}
