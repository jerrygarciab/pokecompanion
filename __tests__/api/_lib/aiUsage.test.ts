import type { VercelResponse } from '@vercel/node';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Unit tests for AI usage tracking and daily limit enforcement.
 *
 * **Validates: Requirements 13.2, 13.4, 13.5, 13.6**
 */

// Mock supabaseAdmin
vi.mock('../../../api/_lib/supabase', () => ({
  supabaseAdmin: {
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

// Mock features
vi.mock('../../../api/_lib/features', () => ({
  features: {
    aiRequestsPerDay: 500,
  },
}));

import {
  checkDailyLimit,
  recordAIUsage,
  handleDailyLimitExceeded,
} from '../../../api/_lib/aiUsage';
import { supabaseAdmin } from '../../../api/_lib/supabase';

function mockSupabaseSelectDailyUsage(
  data: { request_count: number } | null,
  error: unknown = null,
) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
  };
  (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);
  return chain;
}

function createMockResponse(): VercelResponse {
  const res: Partial<VercelResponse> = {
    status: vi.fn().mockReturnThis(),
    setHeader: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return res as VercelResponse;
}

describe('AI Usage Tracking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // Set time to 2024-06-15T14:30:00Z
    vi.setSystemTime(new Date('2024-06-15T14:30:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('checkDailyLimit', () => {
    it('returns allowed=true when no usage exists for today', async () => {
      mockSupabaseSelectDailyUsage(null);

      const result = await checkDailyLimit('user-123');

      expect(result.allowed).toBe(true);
      expect(result.currentCount).toBe(0);
      expect(result.resetAt).toBe('2024-06-16T00:00:00Z');
    });

    it('returns allowed=true when usage is below limit', async () => {
      mockSupabaseSelectDailyUsage({ request_count: 499 });

      const result = await checkDailyLimit('user-123');

      expect(result.allowed).toBe(true);
      expect(result.currentCount).toBe(499);
    });

    it('returns allowed=false when usage equals limit', async () => {
      mockSupabaseSelectDailyUsage({ request_count: 500 });

      const result = await checkDailyLimit('user-123');

      expect(result.allowed).toBe(false);
      expect(result.currentCount).toBe(500);
      expect(result.resetAt).toBe('2024-06-16T00:00:00Z');
    });

    it('returns allowed=false when usage exceeds limit', async () => {
      mockSupabaseSelectDailyUsage({ request_count: 501 });

      const result = await checkDailyLimit('user-123');

      expect(result.allowed).toBe(false);
      expect(result.currentCount).toBe(501);
    });

    it('returns allowed=true on database error (fail-open)', async () => {
      mockSupabaseSelectDailyUsage(null, { message: 'Connection failed' });

      const result = await checkDailyLimit('user-123');

      expect(result.allowed).toBe(true);
      expect(result.currentCount).toBe(0);
    });

    it("queries the correct table with user_id and today's date", async () => {
      const chain = mockSupabaseSelectDailyUsage(null);

      await checkDailyLimit('user-abc');

      expect(supabaseAdmin.from).toHaveBeenCalledWith('ai_daily_usage');
      expect(chain.select).toHaveBeenCalledWith('request_count');
      expect(chain.eq).toHaveBeenCalledWith('user_id', 'user-abc');
      expect(chain.eq).toHaveBeenCalledWith('date', '2024-06-15');
    });
  });

  describe('recordAIUsage', () => {
    it('calls rpc to increment daily usage and inserts usage log', async () => {
      (supabaseAdmin.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({ error: null });

      const insertMock = vi.fn().mockResolvedValue({ error: null });
      (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue({
        insert: insertMock,
      });

      await recordAIUsage('user-123', 'team-builder', 100, 200);

      expect(supabaseAdmin.rpc).toHaveBeenCalledWith('increment_ai_daily_usage', {
        p_user_id: 'user-123',
        p_date: '2024-06-15',
        p_tokens: 300,
      });

      expect(supabaseAdmin.from).toHaveBeenCalledWith('ai_usage');
      expect(insertMock).toHaveBeenCalledWith({
        user_id: 'user-123',
        endpoint: 'team-builder',
        input_tokens: 100,
        output_tokens: 200,
        total_tokens: 300,
      });
    });

    it('falls back to manual upsert when rpc fails and record exists', async () => {
      (supabaseAdmin.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({
        error: { message: 'function not found' },
      });

      const selectChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({
          data: { request_count: 5, total_tokens: 1000 },
          error: null,
        }),
      };

      // The update chain needs eq to return itself for chaining, then resolve
      const updateEqFn = vi.fn().mockImplementation(() => {
        // Return a thenable for the last call in the chain (await)
        return {
          eq: updateEqFn,
          then: (resolve: (val: unknown) => void) => resolve({ error: null }),
        };
      });
      const updateChain = {
        update: vi.fn().mockReturnValue({ eq: updateEqFn }),
      };

      const insertMock = vi.fn().mockResolvedValue({ error: null });

      let fromCallCount = 0;
      (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockImplementation((table: string) => {
        fromCallCount++;
        if (table === 'ai_daily_usage' && fromCallCount === 1) {
          return selectChain;
        }
        if (table === 'ai_daily_usage' && fromCallCount === 2) {
          return updateChain;
        }
        // ai_usage insert
        return { insert: insertMock };
      });

      await recordAIUsage('user-123', 'battle-assistant', 50, 150);

      expect(selectChain.select).toHaveBeenCalledWith('request_count, total_tokens');
    });

    it('falls back to insert when rpc fails and no record exists', async () => {
      (supabaseAdmin.rpc as ReturnType<typeof vi.fn>).mockResolvedValue({
        error: { message: 'function not found' },
      });

      const selectChain = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      };

      const insertDailyMock = vi.fn().mockResolvedValue({ error: null });
      const insertLogMock = vi.fn().mockResolvedValue({ error: null });

      let fromCallCount = 0;
      (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockImplementation((table: string) => {
        fromCallCount++;
        if (table === 'ai_daily_usage' && fromCallCount === 1) {
          return selectChain;
        }
        if (table === 'ai_daily_usage' && fromCallCount === 2) {
          return { insert: insertDailyMock };
        }
        return { insert: insertLogMock };
      });

      await recordAIUsage('user-123', 'team-builder', 80, 120);

      expect(insertDailyMock).toHaveBeenCalledWith({
        user_id: 'user-123',
        date: '2024-06-15',
        request_count: 1,
        total_tokens: 200,
      });
    });
  });

  describe('handleDailyLimitExceeded', () => {
    it('returns 429 with correct headers and body', () => {
      const res = createMockResponse();
      const resetAt = '2024-06-16T00:00:00Z';

      handleDailyLimitExceeded(res, resetAt);

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
      expect(res.json).toHaveBeenCalledWith({
        error: 'Daily AI request limit reached',
        message: `You have reached your daily AI request limit. The limit resets at ${resetAt}.`,
        resetAt,
      });
    });

    it('calculates Retry-After as seconds until reset', () => {
      const res = createMockResponse();
      // Current time: 2024-06-15T14:30:00Z, reset: 2024-06-16T00:00:00Z
      // Difference: 9.5 hours = 34200 seconds
      const resetAt = '2024-06-16T00:00:00Z';

      handleDailyLimitExceeded(res, resetAt);

      expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '34200');
    });

    it('returns at least 1 second for Retry-After even if reset is imminent', () => {
      // Set time to just before midnight
      vi.setSystemTime(new Date('2024-06-15T23:59:59.500Z'));
      const res = createMockResponse();
      const resetAt = '2024-06-16T00:00:00Z';

      handleDailyLimitExceeded(res, resetAt);

      expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '1');
    });
  });
});
