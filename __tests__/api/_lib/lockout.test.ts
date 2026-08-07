import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * Unit tests for account lockout logic.
 *
 * **Validates: Requirements 1.7**
 *
 * Tests the lockout module's core behavior:
 * - Locks after 5 consecutive failures within 15 minutes
 * - Successful login resets the counter
 * - Failures outside the 15-minute window don't count
 * - Fewer than 5 failures don't trigger lockout
 */

// Mock supabaseAdmin before importing lockout
vi.mock('../../../api/_lib/supabase', () => ({
  supabaseAdmin: {
    from: vi.fn(),
  },
}));

import { isAccountLocked, recordAuthAttempt, LOCKOUT_MESSAGE } from '../../../api/_lib/lockout';
import { supabaseAdmin } from '../../../api/_lib/supabase';

// Helper to create mock chain for Supabase queries
function mockSupabaseSelect(
  data: Array<{ success: boolean; attempted_at: string }> | null,
  error: unknown = null,
) {
  const chain = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({ data, error }),
  };
  (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);
  return chain;
}

function mockSupabaseInsert(error: unknown = null) {
  const chain = {
    insert: vi.fn().mockResolvedValue({ data: null, error }),
  };
  (supabaseAdmin.from as ReturnType<typeof vi.fn>).mockReturnValue(chain);
  return chain;
}

describe('Account Lockout Logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('isAccountLocked', () => {
    it('returns false when there are no attempts', async () => {
      mockSupabaseSelect([]);
      const result = await isAccountLocked('test@example.com');
      expect(result).toBe(false);
    });

    it('returns false when there are fewer than 5 consecutive failures', async () => {
      const now = Date.now();
      mockSupabaseSelect([
        { success: false, attempted_at: new Date(now - 1000).toISOString() },
        { success: false, attempted_at: new Date(now - 2000).toISOString() },
        { success: false, attempted_at: new Date(now - 3000).toISOString() },
        { success: false, attempted_at: new Date(now - 4000).toISOString() },
      ]);
      const result = await isAccountLocked('test@example.com');
      expect(result).toBe(false);
    });

    it('returns true when there are exactly 5 consecutive failures', async () => {
      const now = Date.now();
      mockSupabaseSelect([
        { success: false, attempted_at: new Date(now - 1000).toISOString() },
        { success: false, attempted_at: new Date(now - 2000).toISOString() },
        { success: false, attempted_at: new Date(now - 3000).toISOString() },
        { success: false, attempted_at: new Date(now - 4000).toISOString() },
        { success: false, attempted_at: new Date(now - 5000).toISOString() },
      ]);
      const result = await isAccountLocked('test@example.com');
      expect(result).toBe(true);
    });

    it('returns true when there are more than 5 consecutive failures', async () => {
      const now = Date.now();
      mockSupabaseSelect([
        { success: false, attempted_at: new Date(now - 1000).toISOString() },
        { success: false, attempted_at: new Date(now - 2000).toISOString() },
        { success: false, attempted_at: new Date(now - 3000).toISOString() },
        { success: false, attempted_at: new Date(now - 4000).toISOString() },
        { success: false, attempted_at: new Date(now - 5000).toISOString() },
        { success: false, attempted_at: new Date(now - 6000).toISOString() },
        { success: false, attempted_at: new Date(now - 7000).toISOString() },
      ]);
      const result = await isAccountLocked('test@example.com');
      expect(result).toBe(true);
    });

    it('returns false when a successful attempt resets the counter (success before 5 failures)', async () => {
      const now = Date.now();
      mockSupabaseSelect([
        { success: false, attempted_at: new Date(now - 1000).toISOString() },
        { success: false, attempted_at: new Date(now - 2000).toISOString() },
        { success: false, attempted_at: new Date(now - 3000).toISOString() },
        { success: true, attempted_at: new Date(now - 4000).toISOString() }, // resets counter
        { success: false, attempted_at: new Date(now - 5000).toISOString() },
        { success: false, attempted_at: new Date(now - 6000).toISOString() },
        { success: false, attempted_at: new Date(now - 7000).toISOString() },
      ]);
      const result = await isAccountLocked('test@example.com');
      expect(result).toBe(false); // only 3 consecutive failures since last success
    });

    it('returns true when 5+ failures after a success within the window', async () => {
      const now = Date.now();
      mockSupabaseSelect([
        { success: false, attempted_at: new Date(now - 1000).toISOString() },
        { success: false, attempted_at: new Date(now - 2000).toISOString() },
        { success: false, attempted_at: new Date(now - 3000).toISOString() },
        { success: false, attempted_at: new Date(now - 4000).toISOString() },
        { success: false, attempted_at: new Date(now - 5000).toISOString() },
        { success: true, attempted_at: new Date(now - 6000).toISOString() },
      ]);
      const result = await isAccountLocked('test@example.com');
      expect(result).toBe(true); // 5 failures since the success
    });

    it('returns false on database query error (fail open)', async () => {
      mockSupabaseSelect(null, new Error('Database error'));
      const result = await isAccountLocked('test@example.com');
      expect(result).toBe(false);
    });

    it('queries the correct table with email filter and time window', async () => {
      const chain = mockSupabaseSelect([]);
      await isAccountLocked('user@test.com');

      expect(supabaseAdmin.from).toHaveBeenCalledWith('auth_attempts');
      expect(chain.select).toHaveBeenCalledWith('success, attempted_at');
      expect(chain.eq).toHaveBeenCalledWith('email', 'user@test.com');
      expect(chain.gte).toHaveBeenCalledWith('attempted_at', expect.any(String));
      expect(chain.order).toHaveBeenCalledWith('attempted_at', { ascending: false });
    });
  });

  describe('recordAuthAttempt', () => {
    it('inserts a failed attempt record', async () => {
      const chain = mockSupabaseInsert();
      await recordAuthAttempt('test@example.com', false, '192.168.1.1');

      expect(supabaseAdmin.from).toHaveBeenCalledWith('auth_attempts');
      expect(chain.insert).toHaveBeenCalledWith({
        email: 'test@example.com',
        success: false,
        ip_address: '192.168.1.1',
        attempted_at: expect.any(String),
      });
    });

    it('inserts a successful attempt record', async () => {
      const chain = mockSupabaseInsert();
      await recordAuthAttempt('test@example.com', true, '10.0.0.1');

      expect(chain.insert).toHaveBeenCalledWith({
        email: 'test@example.com',
        success: true,
        ip_address: '10.0.0.1',
        attempted_at: expect.any(String),
      });
    });

    it('inserts with null ip_address when not provided', async () => {
      const chain = mockSupabaseInsert();
      await recordAuthAttempt('test@example.com', false);

      expect(chain.insert).toHaveBeenCalledWith({
        email: 'test@example.com',
        success: false,
        ip_address: null,
        attempted_at: expect.any(String),
      });
    });
  });

  describe('LOCKOUT_MESSAGE', () => {
    it('contains the expected message', () => {
      expect(LOCKOUT_MESSAGE).toBe(
        'Account temporarily locked due to too many failed attempts. Please try again in 15 minutes.',
      );
    });
  });
});
