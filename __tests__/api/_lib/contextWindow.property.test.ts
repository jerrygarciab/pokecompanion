/**
 * Property 6: Conversation context window
 *
 * For any conversation history of N messages:
 * - When N > 50 (default maxMessages): result contains exactly 50 messages
 * - When N <= 50: result contains exactly N messages (all included)
 * - The result always contains the LAST maxMessages messages (i.e., messages.slice(-maxMessages))
 * - Output preserves input order (no reordering)
 * - With custom maxMessages M: same logic applies with M instead of 50
 *
 * **Validates: Requirements 4.6**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import { buildContextWindow, type ChatMessage } from '../../../api/_lib/contextWindow';

// --- Generators ---

/**
 * Generates a valid ChatMessage with arbitrary role and content.
 */
const chatMessageArb: fc.Arbitrary<ChatMessage> = fc.record({
  role: fc.constantFrom<'user' | 'assistant' | 'system'>('user', 'assistant', 'system'),
  content: fc.string({ minLength: 1, maxLength: 200 }),
});

/**
 * Generates an array of ChatMessages with length between min and max.
 */
const messageArrayArb = (minLength: number, maxLength: number) =>
  fc.array(chatMessageArb, { minLength, maxLength });

/**
 * Generates a custom maxMessages value (positive integer).
 */
const maxMessagesArb = fc.integer({ min: 1, max: 100 });

describe('Property 6: Conversation context window', () => {
  it('returns exactly 50 messages when N > 50 (default limit)', () => {
    fc.assert(
      fc.property(messageArrayArb(51, 200), (messages) => {
        const result = buildContextWindow(messages);
        expect(result).toHaveLength(50);
      }),
      { numRuns: 200 },
    );
  });

  it('returns all N messages when N <= 50 (default limit)', () => {
    fc.assert(
      fc.property(messageArrayArb(0, 50), (messages) => {
        const result = buildContextWindow(messages);
        expect(result).toHaveLength(messages.length);
        expect(result).toEqual(messages);
      }),
      { numRuns: 200 },
    );
  });

  it('result is always messages.slice(-50) or all messages when N <= 50', () => {
    fc.assert(
      fc.property(messageArrayArb(0, 200), (messages) => {
        const result = buildContextWindow(messages);
        if (messages.length <= 50) {
          expect(result).toEqual(messages);
        } else {
          expect(result).toEqual(messages.slice(-50));
        }
      }),
      { numRuns: 300 },
    );
  });

  it('output preserves input order (no reordering)', () => {
    fc.assert(
      fc.property(messageArrayArb(0, 200), (messages) => {
        const result = buildContextWindow(messages);
        // Find the start index of result within messages
        const startIndex = messages.length - result.length;
        for (let i = 0; i < result.length; i++) {
          expect(result[i]).toEqual(messages[startIndex + i]);
        }
      }),
      { numRuns: 200 },
    );
  });

  it('with custom maxMessages M: returns exactly M messages when N > M', () => {
    fc.assert(
      fc.property(
        maxMessagesArb,
        fc.integer({ min: 1, max: 200 }),
        (maxMessages, extraMessages) => {
          const totalLength = maxMessages + extraMessages;
          // Generate messages array of length > maxMessages
          const messages: ChatMessage[] = Array.from({ length: totalLength }, (_, i) => ({
            role: (['user', 'assistant', 'system'] as const)[i % 3],
            content: `msg-${i}`,
          }));

          const result = buildContextWindow(messages, maxMessages);
          expect(result).toHaveLength(maxMessages);
          expect(result).toEqual(messages.slice(-maxMessages));
        },
      ),
      { numRuns: 200 },
    );
  });

  it('with custom maxMessages M: returns all messages when N <= M', () => {
    fc.assert(
      fc.property(maxMessagesArb, (maxMessages) => {
        // Generate messages array with length <= maxMessages
        const length = Math.floor(Math.random() * (maxMessages + 1));
        const messages: ChatMessage[] = Array.from({ length }, (_, i) => ({
          role: (['user', 'assistant', 'system'] as const)[i % 3],
          content: `msg-${i}`,
        }));

        const result = buildContextWindow(messages, maxMessages);
        expect(result).toHaveLength(messages.length);
        expect(result).toEqual(messages);
      }),
      { numRuns: 200 },
    );
  });
});
