import { describe, it, expect } from 'vitest';

import { buildContextWindow, type ChatMessage } from '../../../api/_lib/contextWindow';

/**
 * Unit tests for AI context window builder.
 *
 * **Validates: Requirements 4.6**
 */

function makeMessages(count: number): ChatMessage[] {
  return Array.from({ length: count }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'assistant',
    content: `Message ${i + 1}`,
  }));
}

describe('buildContextWindow', () => {
  it('returns all messages when count is below default limit', () => {
    const messages = makeMessages(10);
    const result = buildContextWindow(messages);
    expect(result).toEqual(messages);
    expect(result).toHaveLength(10);
  });

  it('returns all messages when count equals default limit', () => {
    const messages = makeMessages(50);
    const result = buildContextWindow(messages);
    expect(result).toEqual(messages);
    expect(result).toHaveLength(50);
  });

  it('returns only the most recent 50 messages when count exceeds default limit', () => {
    const messages = makeMessages(100);
    const result = buildContextWindow(messages);
    expect(result).toHaveLength(50);
    expect(result[0].content).toBe('Message 51');
    expect(result[49].content).toBe('Message 100');
  });

  it('respects a custom maxMessages parameter', () => {
    const messages = makeMessages(20);
    const result = buildContextWindow(messages, 5);
    expect(result).toHaveLength(5);
    expect(result[0].content).toBe('Message 16');
    expect(result[4].content).toBe('Message 20');
  });

  it('returns all messages when custom limit exceeds message count', () => {
    const messages = makeMessages(3);
    const result = buildContextWindow(messages, 100);
    expect(result).toEqual(messages);
    expect(result).toHaveLength(3);
  });

  it('handles empty message array', () => {
    const result = buildContextWindow([]);
    expect(result).toEqual([]);
    expect(result).toHaveLength(0);
  });

  it('preserves message order (most recent last)', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'System prompt' },
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there' },
      { role: 'user', content: 'Build me a team' },
      { role: 'assistant', content: 'Sure, what format?' },
    ];
    const result = buildContextWindow(messages, 3);
    expect(result).toEqual([
      { role: 'assistant', content: 'Hi there' },
      { role: 'user', content: 'Build me a team' },
      { role: 'assistant', content: 'Sure, what format?' },
    ]);
  });
});
