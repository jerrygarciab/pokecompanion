/**
 * Battle Assistant AI agent route (POST).
 *
 * Provides a concise battle advisor for competitive Pokémon battles.
 * Streams responses via SSE with tool-calling support.
 *
 * Requirements: 7.3, 7.5, 9.7
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';

import { checkDailyLimit, recordAIUsage, handleDailyLimitExceeded } from '../_lib/aiUsage';
import { buildContextWindow, type ChatMessage } from '../_lib/contextWindow';
import { formatSSEStream } from '../_lib/openai';
import { battleEventSchema } from '../_lib/schemas';
import { supabaseAdmin } from '../_lib/supabase';
import { withAuth, type AuthenticatedRequest } from '../_middleware/auth';
import { corsMiddleware } from '../_middleware/cors';
import { sanitizeUserInput } from '../_middleware/sanitize';

// --- Constants ---

const SYSTEM_PROMPT =
  'You are a concise battle advisor. Provide actionable recommendations for competitive Pokémon battles. ' +
  'Keep initial responses brief (under 280 characters). Explain more only when asked.';

const MAX_CONTEXT_MESSAGES = 30;
const MAX_OUTPUT_TOKENS = 4096;
const TEMPERATURE = 0.3;

// --- Tool Definitions ---

const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_pokemon',
      description:
        'Fetch detailed Pokémon data including base stats, types, abilities, and common competitive sets.',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'The name or ID of the Pokémon to look up',
          },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_type_matchups',
      description:
        'Get type effectiveness data showing which types are super-effective, not very effective, or immune against a given type or combination of types.',
      parameters: {
        type: 'object',
        properties: {
          types: {
            type: 'array',
            items: { type: 'string' },
            description: 'One or two types to check matchups for (e.g., ["fire", "flying"])',
          },
        },
        required: ['types'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_speed_tiers',
      description:
        'Compare speed stats between Pokémon with modifiers such as Choice Scarf, Tailwind, or nature boosts to determine turn order.',
      parameters: {
        type: 'object',
        properties: {
          pokemon: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of Pokémon names to compare speed for',
          },
          modifiers: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Active speed modifiers (e.g., "Choice Scarf", "Tailwind", "Trick Room", "Paralysis")',
          },
        },
        required: ['pokemon'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calc_damage',
      description:
        'Estimate the damage range for a specific move from one Pokémon against another, accounting for types, stats, items, and abilities.',
      parameters: {
        type: 'object',
        properties: {
          attacker: {
            type: 'string',
            description: 'The name of the attacking Pokémon',
          },
          defender: {
            type: 'string',
            description: 'The name of the defending Pokémon',
          },
          move: {
            type: 'string',
            description: 'The move being used',
          },
          conditions: {
            type: 'object',
            properties: {
              weather: {
                type: 'string',
                description: 'Active weather (sun, rain, sand, snow, none)',
              },
              terrain: {
                type: 'string',
                description: 'Active terrain (electric, grassy, misty, psychic, none)',
              },
              attackerItem: { type: 'string', description: 'Item held by attacker' },
              defenderItem: { type: 'string', description: 'Item held by defender' },
            },
            description: 'Optional battle conditions affecting damage',
          },
        },
        required: ['attacker', 'defender', 'move'],
      },
    },
  },
];

// --- Route Handler ---

async function battleAssistantHandler(
  req: AuthenticatedRequest,
  res: VercelResponse,
): Promise<void> {
  // Only accept POST
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // 1. Validate input with battleEventSchema
  const parseResult = battleEventSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({
      error: 'Validation failed',
      details: parseResult.error.flatten().fieldErrors,
    });
    return;
  }

  const { message, sessionId } = parseResult.data;
  const userId = req.user.id;

  // 2. Check daily limit (reject with 429 if exceeded)
  const limitResult = await checkDailyLimit(userId);
  if (!limitResult.allowed) {
    handleDailyLimitExceeded(res, limitResult.resetAt);
    return;
  }

  // 3. Sanitize user message
  const sanitizedMessage = sanitizeUserInput(message);

  // 4. Load session history from DB (battle_sessions table)
  let sessionMessages: ChatMessage[] = [];

  const { data: session, error } = await supabaseAdmin
    .from('battle_sessions')
    .select('messages')
    .eq('id', sessionId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('Error loading battle session:', error.message);
  }

  if (session?.messages) {
    sessionMessages = session.messages as ChatMessage[];
  } else if (!session) {
    // Session not found
    res.status(404).json({ error: 'Battle session not found' });
    return;
  }

  // 5. Build context window (last 30 messages)
  const contextMessages = buildContextWindow(sessionMessages, MAX_CONTEXT_MESSAGES);

  // Build full message array for OpenAI
  const openaiMessages: ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...contextMessages.map((msg) => ({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    })),
    { role: 'user', content: sanitizedMessage },
  ];

  // 6. Call OpenAI with system prompt + context + tools + user message
  // 7. Stream response via SSE
  try {
    await formatSSEStream(
      {
        messages: openaiMessages,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        temperature: TEMPERATURE,
        tools,
      },
      res,
    );

    // 8. Record usage on success
    await recordAIUsage(userId, 'battle-assistant', openaiMessages.length * 50, MAX_OUTPUT_TOKENS);

    // Persist the new message to session history
    const updatedMessages: ChatMessage[] = [
      ...sessionMessages,
      { role: 'user', content: sanitizedMessage },
    ];

    await supabaseAdmin
      .from('battle_sessions')
      .update({
        messages: updatedMessages,
      })
      .eq('id', sessionId)
      .eq('user_id', userId);
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : 'AI service temporarily unavailable';

    // If headers not yet sent, respond with JSON error
    if (!res.headersSent) {
      res.status(503).json({ error: errorMessage });
    }
    // Don't record usage for failed requests
  }
}

// --- Export with CORS + Auth ---

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await corsMiddleware(req, res, async () => {
    await withAuth(battleAssistantHandler)(req, res);
  });
}
