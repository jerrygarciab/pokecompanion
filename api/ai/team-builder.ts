/**
 * Team Builder AI agent route (POST).
 *
 * Provides a conversational AI assistant for building competitive Pokémon teams.
 * Streams responses via SSE with tool-calling support.
 *
 * Requirements: 4.2, 4.3, 4.6, 9.7
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';

import { checkDailyLimit, recordAIUsage, handleDailyLimitExceeded } from '../_lib/aiUsage';
import { buildContextWindow, type ChatMessage } from '../_lib/contextWindow';
import { formatSSEStream } from '../_lib/openai';
import { chatMessageSchema } from '../_lib/schemas';
import { supabaseAdmin } from '../_lib/supabase';
import { withAuth, type AuthenticatedRequest } from '../_middleware/auth';
import { corsMiddleware } from '../_middleware/cors';
import { sanitizeUserInput } from '../_middleware/sanitize';

// --- Constants ---

const SYSTEM_PROMPT =
  'You are a competitive Pokémon expert and team builder. Help the user build viable competitive teams. ' +
  'Consider type synergy, meta threats, role compression, and format-specific rules. ' +
  'When suggesting Pokémon, include recommended movesets, items, abilities, EVs, and natures. ' +
  'Explain your reasoning for each suggestion.';

const MAX_CONTEXT_MESSAGES = 50;
const MAX_OUTPUT_TOKENS = 4096;
const TEMPERATURE = 0.7;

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
      name: 'get_format_rules',
      description:
        'Get the rules, banlists, and clauses for a competitive format (VGC, Smogon OU, Battle Stadium, casual).',
      parameters: {
        type: 'object',
        properties: {
          format: {
            type: 'string',
            enum: ['vgc', 'smogon_ou', 'battle_stadium', 'casual'],
            description: 'The competitive format to get rules for',
          },
        },
        required: ['format'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_movepool',
      description:
        'Get the full list of learnable moves for a Pokémon, optionally filtered by move category (physical, special, status).',
      parameters: {
        type: 'object',
        properties: {
          pokemon: {
            type: 'string',
            description: 'The name or ID of the Pokémon',
          },
          category: {
            type: 'string',
            enum: ['physical', 'special', 'status'],
            description: 'Optional filter by move category',
          },
        },
        required: ['pokemon'],
      },
    },
  },
];

// --- Route Handler ---

async function teamBuilderHandler(req: AuthenticatedRequest, res: VercelResponse): Promise<void> {
  // Only accept POST
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // 1. Validate input with chatMessageSchema
  const parseResult = chatMessageSchema.safeParse(req.body);
  if (!parseResult.success) {
    res.status(400).json({
      error: 'Validation failed',
      details: parseResult.error.flatten().fieldErrors,
    });
    return;
  }

  const { message, conversationId } = parseResult.data;
  const userId = req.user.id;

  // 2. Check daily limit (reject with 429 if exceeded)
  const limitResult = await checkDailyLimit(userId);
  if (!limitResult.allowed) {
    handleDailyLimitExceeded(res, limitResult.resetAt);
    return;
  }

  // 3. Sanitize user message
  const sanitizedMessage = sanitizeUserInput(message);

  // 4. Load conversation history from DB (team_builder_conversations table)
  let conversationMessages: ChatMessage[] = [];
  let activeConversationId = conversationId;

  if (conversationId) {
    const { data: conversation, error } = await supabaseAdmin
      .from('team_builder_conversations')
      .select('messages')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error loading conversation:', error.message);
    }

    if (conversation?.messages) {
      conversationMessages = conversation.messages as ChatMessage[];
    }
  } else {
    // Create a new conversation
    const { data: newConversation, error } = await supabaseAdmin
      .from('team_builder_conversations')
      .insert({
        user_id: userId,
        format: 'casual', // default format; updated via conversation
        messages: [],
      })
      .select('id')
      .single();

    if (error) {
      console.error('Error creating conversation:', error.message);
      res.status(500).json({ error: 'Failed to create conversation' });
      return;
    }

    activeConversationId = newConversation.id;
  }

  // 5. Build context window (last 50 messages)
  const contextMessages = buildContextWindow(conversationMessages, MAX_CONTEXT_MESSAGES);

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
    // Note: We record a conservative estimate since streaming doesn't easily expose token counts.
    // The actual token count will be logged via OpenAI's billing.
    await recordAIUsage(userId, 'team-builder', openaiMessages.length * 50, MAX_OUTPUT_TOKENS);

    // Persist the new message to conversation history
    const updatedMessages: ChatMessage[] = [
      ...conversationMessages,
      { role: 'user', content: sanitizedMessage },
    ];

    await supabaseAdmin
      .from('team_builder_conversations')
      .update({
        messages: updatedMessages,
        updated_at: new Date().toISOString(),
      })
      .eq('id', activeConversationId)
      .eq('user_id', userId);
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : 'AI service temporarily unavailable';

    // If headers not yet sent, respond with JSON error
    if (!res.headersSent) {
      res.status(503).json({ error: errorMessage });
    }
    // Don't record usage for failed requests (Requirement 13.6)
  }
}

// --- Export with CORS + Auth ---

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await corsMiddleware(req, res, async () => {
    await withAuth(teamBuilderHandler)(req, res);
  });
}
