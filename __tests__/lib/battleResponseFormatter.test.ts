import { describe, it, expect } from 'vitest';

import { formatBattleResponse, FormattedBattleResponse } from '../../lib/battleResponseFormatter';

describe('formatBattleResponse', () => {
  describe('responses within 280 character limit', () => {
    it('returns short response as-is when under limit', () => {
      const input = 'Use Thunderbolt. It hits Gyarados super effectively.';
      const result = formatBattleResponse(input);

      expect(result).toEqual({
        shortResponse: input,
        fullResponse: null,
        wasTruncated: false,
      });
    });

    it('returns exactly 280-character response as-is', () => {
      const input = 'a'.repeat(280);
      const result = formatBattleResponse(input);

      expect(result).toEqual({
        shortResponse: input,
        fullResponse: null,
        wasTruncated: false,
      });
    });

    it('handles empty string', () => {
      const result = formatBattleResponse('');

      expect(result).toEqual({
        shortResponse: '',
        fullResponse: null,
        wasTruncated: false,
      });
    });

    it('handles single character', () => {
      const result = formatBattleResponse('x');

      expect(result).toEqual({
        shortResponse: 'x',
        fullResponse: null,
        wasTruncated: false,
      });
    });
  });

  describe('responses exceeding 280 character limit', () => {
    it('truncates at word boundary with ellipsis', () => {
      const words = 'Switch to Garchomp. ';
      // Build a string that exceeds 280 characters
      const input = words.repeat(20); // 380 chars
      const result = formatBattleResponse(input);

      expect(result.wasTruncated).toBe(true);
      expect(result.fullResponse).toBe(input);
      expect(result.shortResponse.length).toBeLessThanOrEqual(280);
      expect(result.shortResponse.endsWith('...')).toBe(true);
    });

    it('shortResponse never exceeds 280 characters', () => {
      const input = 'word '.repeat(100); // 500 chars
      const result = formatBattleResponse(input);

      expect(result.shortResponse.length).toBeLessThanOrEqual(280);
    });

    it('preserves full response when truncated', () => {
      const input = 'This is a detailed explanation. '.repeat(15);
      const result = formatBattleResponse(input);

      expect(result.fullResponse).toBe(input);
    });

    it('truncates at 281 characters (just over limit)', () => {
      const input = 'a '.repeat(141); // 282 chars
      const result = formatBattleResponse(input);

      expect(result.wasTruncated).toBe(true);
      expect(result.shortResponse.length).toBeLessThanOrEqual(280);
      expect(result.shortResponse.endsWith('...')).toBe(true);
      expect(result.fullResponse).toBe(input);
    });

    it('handles long word without spaces by hard-cutting', () => {
      const input = 'x'.repeat(300);
      const result = formatBattleResponse(input);

      expect(result.wasTruncated).toBe(true);
      expect(result.shortResponse.length).toBeLessThanOrEqual(280);
      expect(result.shortResponse.endsWith('...')).toBe(true);
      expect(result.fullResponse).toBe(input);
    });

    it('does not break mid-word when space is available', () => {
      // Create a string where a word straddles the 277-char mark
      const prefix = 'a '.repeat(135); // 270 chars
      const input = prefix + 'longword that continues beyond the limit and is very long';
      const result = formatBattleResponse(input);

      expect(result.wasTruncated).toBe(true);
      expect(result.shortResponse.length).toBeLessThanOrEqual(280);
      // Should not cut in the middle of "longword"
      expect(result.shortResponse).not.toMatch(/longwor\.\.\.$/);
    });
  });

  describe('return type structure', () => {
    it('returns correct shape for non-truncated response', () => {
      const result = formatBattleResponse('short');

      expect(result).toHaveProperty('shortResponse');
      expect(result).toHaveProperty('fullResponse');
      expect(result).toHaveProperty('wasTruncated');
      expect(typeof result.shortResponse).toBe('string');
      expect(result.fullResponse).toBeNull();
      expect(typeof result.wasTruncated).toBe('boolean');
    });

    it('returns correct shape for truncated response', () => {
      const input = 'word '.repeat(100);
      const result = formatBattleResponse(input);

      expect(typeof result.shortResponse).toBe('string');
      expect(typeof result.fullResponse).toBe('string');
      expect(typeof result.wasTruncated).toBe('boolean');
    });
  });
});
