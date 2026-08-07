/**
 * AI Usage tracking and daily limit enforcement.
 *
 * Provides utilities for:
 * - Checking if a user has exceeded their daily AI request limit
 * - Recording successful AI usage (request count + token tracking)
 * - Returning a 429 response when the daily limit is exceeded
 *
 * Requirements: 13.2, 13.4, 13.5, 13.6
 */
import type { VercelResponse } from '@vercel/node';

import { features } from './features';
import { supabaseAdmin } from './supabase';

/**
 * Returns the current UTC date string in YYYY-MM-DD format.
 */
function getTodayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Returns the next midnight UTC as an ISO string (reset time for daily limits).
 */
function getNextMidnightUTC(): string {
  const now = new Date();
  const tomorrow = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  return tomorrow.toISOString().replace('.000Z', 'Z');
}

export interface DailyLimitResult {
  allowed: boolean;
  resetAt: string;
  currentCount: number;
}

/**
 * Checks whether a user has exceeded their daily AI request limit.
 *
 * Queries the `ai_daily_usage` table for today's count, and compares
 * against `features.aiRequestsPerDay` (personal=500, friends=200, public=100).
 *
 * @param userId - The authenticated user's ID
 * @returns Object indicating whether the request is allowed, the reset time, and current count
 */
export async function checkDailyLimit(userId: string): Promise<DailyLimitResult> {
  const today = getTodayUTC();
  const resetAt = getNextMidnightUTC();
  const limit = features.aiRequestsPerDay;

  const { data, error } = await supabaseAdmin
    .from('ai_daily_usage')
    .select('request_count')
    .eq('user_id', userId)
    .eq('date', today)
    .maybeSingle();

  if (error) {
    // On DB error, default to allowing the request (fail-open for availability)
    console.error('Error checking daily AI usage:', error.message);
    return { allowed: true, resetAt, currentCount: 0 };
  }

  const currentCount = data?.request_count ?? 0;

  if (currentCount >= limit) {
    return { allowed: false, resetAt, currentCount };
  }

  return { allowed: true, resetAt, currentCount };
}

/**
 * Records a successful AI request for usage tracking.
 *
 * - Upserts `ai_daily_usage` for today (increments request_count and adds tokens)
 * - Inserts a detailed row into `ai_usage` for per-request logging
 *
 * Only called on SUCCESSFUL responses — failed/timed-out requests are NOT counted.
 *
 * @param userId - The authenticated user's ID
 * @param endpoint - The AI endpoint used ('team-builder' or 'battle-assistant')
 * @param inputTokens - Number of input tokens consumed
 * @param outputTokens - Number of output tokens consumed
 */
export async function recordAIUsage(
  userId: string,
  endpoint: string,
  inputTokens: number,
  outputTokens: number,
): Promise<void> {
  const today = getTodayUTC();
  const totalTokens = inputTokens + outputTokens;

  // Upsert daily usage counter
  const { error: dailyError } = await supabaseAdmin.rpc('increment_ai_daily_usage', {
    p_user_id: userId,
    p_date: today,
    p_tokens: totalTokens,
  });

  if (dailyError) {
    // Fallback: manual upsert if RPC doesn't exist
    const { data: existing } = await supabaseAdmin
      .from('ai_daily_usage')
      .select('request_count, total_tokens')
      .eq('user_id', userId)
      .eq('date', today)
      .maybeSingle();

    if (existing) {
      await supabaseAdmin
        .from('ai_daily_usage')
        .update({
          request_count: existing.request_count + 1,
          total_tokens: existing.total_tokens + totalTokens,
        })
        .eq('user_id', userId)
        .eq('date', today);
    } else {
      await supabaseAdmin.from('ai_daily_usage').insert({
        user_id: userId,
        date: today,
        request_count: 1,
        total_tokens: totalTokens,
      });
    }
  }

  // Insert detailed usage log
  const { error: logError } = await supabaseAdmin.from('ai_usage').insert({
    user_id: userId,
    endpoint,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    total_tokens: totalTokens,
  });

  if (logError) {
    console.error('Error logging AI usage:', logError.message);
  }
}

/**
 * Sends a 429 response indicating the daily AI limit has been exceeded.
 *
 * Includes a Retry-After header with the number of seconds until the next
 * midnight UTC reset.
 *
 * @param res - The Vercel response object
 * @param resetAt - ISO string of the next reset time (midnight UTC)
 */
export function handleDailyLimitExceeded(res: VercelResponse, resetAt: string): void {
  const resetDate = new Date(resetAt);
  const now = new Date();
  const retryAfterSeconds = Math.max(1, Math.ceil((resetDate.getTime() - now.getTime()) / 1000));

  res
    .status(429)
    .setHeader('Retry-After', String(retryAfterSeconds))
    .json({
      error: 'Daily AI request limit reached',
      message: `You have reached your daily AI request limit. The limit resets at ${resetAt}.`,
      resetAt,
    });
}
