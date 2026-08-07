/**
 * GET /api/ai/usage — Returns current daily AI usage stats for the authenticated user.
 *
 * Response: { date, requestCount, totalTokens, dailyLimit, remaining }
 *
 * Requirements: 13.5
 */
import type { VercelResponse } from '@vercel/node';

import { features } from '../_lib/features';
import { supabaseAdmin } from '../_lib/supabase';
import type { AuthenticatedRequest } from '../_middleware/auth';
import { withAuth } from '../_middleware/auth';

function getTodayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

export default withAuth(async (req: AuthenticatedRequest, res: VercelResponse) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const userId = req.user.id;
  const today = getTodayUTC();
  const dailyLimit = features.aiRequestsPerDay;

  const { data, error } = await supabaseAdmin
    .from('ai_daily_usage')
    .select('request_count, total_tokens')
    .eq('user_id', userId)
    .eq('date', today)
    .maybeSingle();

  if (error) {
    console.error('Error fetching AI usage:', error.message);
    res.status(500).json({ error: 'Failed to fetch usage data' });
    return;
  }

  const requestCount = data?.request_count ?? 0;
  const totalTokens = data?.total_tokens ?? 0;
  const remaining = Math.max(0, dailyLimit - requestCount);

  res.status(200).json({
    date: today,
    requestCount,
    totalTokens,
    dailyLimit,
    remaining,
  });
});
