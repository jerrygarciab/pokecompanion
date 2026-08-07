/**
 * Property 12: Battle response format character limit
 *
 * For any AI-generated battle recommendation, the formatted initial response
 * SHALL not exceed 280 characters. If the raw response exceeds 280 characters,
 * it SHALL be truncated with an [Explain More] option preserved.
 *
 * Properties tested:
 * 1. For any input string, shortResponse never exceeds 280 characters
 * 2. If input ≤ 280 chars: shortResponse === input, wasTruncated === false
 * 3. If input > 280 chars: wasTruncated === true, fullResponse === input, shortResponse ends with "..."
 * 4. shortResponse is always a prefix of fullResponse (when truncated)
 *
 * **Validates: Requirements 7.7**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import { formatBattleResponse } from '../../lib/battleResponseFormatter';

const MAX_LENGTH = 280;

// --- Generators ---

/** Arbitrary string that fits within 280 characters */
const shortResponseArb = fc.string({ minLength: 0, maxLength: MAX_LENGTH });

/** Arbitrary string that exceeds 280 characters */
const longResponseArb = fc.string({ minLength: MAX_LENGTH + 1, maxLength: 2000 });

/** Arbitrary string of any length (covers both cases) */
const anyResponseArb = fc.string({ minLength: 0, maxLength: 2000 });

// --- Tests ---

describe('Property 12: Battle response format character limit', () => {
  it('for any input string, shortResponse never exceeds 280 characters', () => {
    fc.assert(
      fc.property(anyResponseArb, (input) => {
        const result = formatBattleResponse(input);
        expect(result.shortResponse.length).toBeLessThanOrEqual(MAX_LENGTH);
      }),
      { numRuns: 1000 },
    );
  });

  it('if input ≤ 280 chars: shortResponse === input and wasTruncated === false', () => {
    fc.assert(
      fc.property(shortResponseArb, (input) => {
        const result = formatBattleResponse(input);
        expect(result.shortResponse).toBe(input);
        expect(result.wasTruncated).toBe(false);
        expect(result.fullResponse).toBeNull();
      }),
      { numRuns: 500 },
    );
  });

  it('if input > 280 chars: wasTruncated === true, fullResponse === input, shortResponse ends with "..."', () => {
    fc.assert(
      fc.property(longResponseArb, (input) => {
        const result = formatBattleResponse(input);
        expect(result.wasTruncated).toBe(true);
        expect(result.fullResponse).toBe(input);
        expect(result.shortResponse.endsWith('...')).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it('shortResponse (minus ellipsis) is always a prefix of fullResponse when truncated', () => {
    fc.assert(
      fc.property(longResponseArb, (input) => {
        const result = formatBattleResponse(input);
        expect(result.wasTruncated).toBe(true);

        // Remove trailing "..." to get the prefix portion
        const prefix = result.shortResponse.slice(0, -3);
        expect(input.startsWith(prefix)).toBe(true);
      }),
      { numRuns: 500 },
    );
  });
});
