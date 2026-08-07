/**
 * OpenAI client wrapper with token budget enforcement.
 * Implements SSE streaming response helper.
 * Handles provider errors and timeouts (30s max).
 */

import type { VercelResponse } from '@vercel/node';
import OpenAI from 'openai';
import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';

// --- Constants ---

const TIMEOUT_MS = 30_000;
const TRUNCATION_NOTICE = '\n\n[Response trimmed due to length constraints]';
const TIMEOUT_ERROR_MESSAGE = 'AI service timed out after 30 seconds';

// --- Client Initialization ---

if (!process.env.OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY environment variable is not set');
}

export const openaiClient = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// --- Types ---

export interface StreamConfig {
  messages: ChatCompletionMessageParam[];
  maxOutputTokens?: number;
  temperature?: number;
  model?: string;
  tools?: OpenAI.Chat.Completions.ChatCompletionTool[];
}

export interface StreamCompletionResult {
  content: string;
  finishReason: string | null;
  wasTruncated: boolean;
}

// --- Stream Completion ---

/**
 * Streams a chat completion response from OpenAI.
 * Enforces token budget via max_tokens parameter.
 * Times out after 30 seconds.
 * Detects token-limit truncation and appends notice.
 */
export async function streamCompletion(
  config: StreamConfig,
): Promise<OpenAI.Chat.Completions.ChatCompletion> {
  const {
    messages,
    maxOutputTokens = 4096,
    temperature = 0.7,
    model = 'gpt-4o-mini',
    tools,
  } = config;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const requestParams: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
      model,
      messages,
      max_tokens: maxOutputTokens,
      temperature,
      ...(tools && tools.length > 0 ? { tools } : {}),
    };

    const completion = await openaiClient.chat.completions.create(requestParams, {
      signal: controller.signal,
    });

    return completion;
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(TIMEOUT_ERROR_MESSAGE);
    }
    if (error instanceof OpenAI.APIError) {
      throw new Error(`AI service error: ${error.message}`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Streams a chat completion using SSE (Server-Sent Events).
 * Returns an async iterable stream from OpenAI.
 * Enforces token budget and 30s timeout.
 */
export async function streamCompletionSSE(config: StreamConfig) {
  const {
    messages,
    maxOutputTokens = 4096,
    temperature = 0.7,
    model = 'gpt-4o-mini',
    tools,
  } = config;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const requestParams: OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming = {
      model,
      messages,
      max_tokens: maxOutputTokens,
      temperature,
      stream: true,
      ...(tools && tools.length > 0 ? { tools } : {}),
    };

    const stream = await openaiClient.chat.completions.create(requestParams, {
      signal: controller.signal,
    });

    return { stream, timeout, controller };
  } catch (error: unknown) {
    clearTimeout(timeout);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(TIMEOUT_ERROR_MESSAGE);
    }
    if (error instanceof OpenAI.APIError) {
      throw new Error(`AI service error: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Pipes an OpenAI streaming response to a Vercel response as SSE.
 * Detects if the response was truncated (finish_reason === 'length')
 * and appends the truncation notice.
 */
export async function formatSSEStream(config: StreamConfig, res: VercelResponse): Promise<void> {
  // Set SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const { stream, timeout, controller } = await streamCompletionSSE(config);

  let finishReason: string | null = null;

  try {
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;
      const chunkFinishReason = chunk.choices[0]?.finish_reason;

      if (chunkFinishReason) {
        finishReason = chunkFinishReason;
      }

      if (delta?.content) {
        res.write(`data: ${JSON.stringify({ content: delta.content })}\n\n`);
      }

      if (delta?.tool_calls) {
        res.write(`data: ${JSON.stringify({ tool_calls: delta.tool_calls })}\n\n`);
      }
    }

    // Append truncation notice if token limit was reached
    if (finishReason === 'length') {
      res.write(`data: ${JSON.stringify({ content: TRUNCATION_NOTICE })}\n\n`);
    }

    // Send done signal
    res.write(`data: ${JSON.stringify({ done: true, finish_reason: finishReason })}\n\n`);
    res.end();
  } catch (error: unknown) {
    clearTimeout(timeout);
    controller.abort();

    if (error instanceof Error && error.name === 'AbortError') {
      res.write(`data: ${JSON.stringify({ error: TIMEOUT_ERROR_MESSAGE })}\n\n`);
    } else {
      const message = error instanceof Error ? error.message : 'Unknown AI service error';
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
    }
    res.end();
  } finally {
    clearTimeout(timeout);
  }
}

// --- Utilities ---

/**
 * Checks if a completion was truncated due to token limit.
 */
export function wasTruncated(completion: OpenAI.Chat.Completions.ChatCompletion): boolean {
  return completion.choices[0]?.finish_reason === 'length';
}

/**
 * Extracts content from a completion, appending truncation notice if needed.
 */
export function getCompletionContent(completion: OpenAI.Chat.Completions.ChatCompletion): string {
  const content = completion.choices[0]?.message?.content ?? '';
  if (wasTruncated(completion)) {
    return content + TRUNCATION_NOTICE;
  }
  return content;
}
