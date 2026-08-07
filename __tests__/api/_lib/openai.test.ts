import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Unit tests for api/_lib/openai.ts
 * Tests: client initialization, token budget enforcement, timeout handling,
 * truncation notice, and SSE formatting.
 * Requirements: 13.1, 13.3, 13.6
 */

// Mock the openai package
vi.mock('openai', () => {
  const mockCreate = vi.fn();
  class MockOpenAI {
    chat = { completions: { create: mockCreate } };
    constructor(config: { apiKey: string }) {
      if (!config.apiKey) throw new Error('Missing API key');
    }
  }
  // Expose APIError class
  class APIError extends Error {
    status: number;
    constructor(message: string, status = 500) {
      super(message);
      this.name = 'APIError';
      this.status = status;
    }
  }
  (MockOpenAI as any).APIError = APIError;
  return { default: MockOpenAI, APIError };
});

// Set env before importing the module
process.env.OPENAI_API_KEY = 'test-key-123';

describe('openai module', () => {
  let openaiModule: typeof import('../../../api/_lib/openai');
  let mockCreate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();
    process.env.OPENAI_API_KEY = 'test-key-123';
    openaiModule = await import('../../../api/_lib/openai');
    mockCreate = (openaiModule.openaiClient as any).chat.completions.create;
    mockCreate.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('openaiClient initialization', () => {
    it('exports a configured OpenAI client', () => {
      expect(openaiModule.openaiClient).toBeDefined();
      expect((openaiModule.openaiClient as any).chat.completions.create).toBeDefined();
    });

    it('throws if OPENAI_API_KEY is not set', async () => {
      vi.resetModules();
      const originalKey = process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_API_KEY;

      await expect(import('../../../api/_lib/openai')).rejects.toThrow(
        'OPENAI_API_KEY environment variable is not set',
      );

      process.env.OPENAI_API_KEY = originalKey;
    });
  });

  describe('streamCompletion', () => {
    it('calls OpenAI with correct parameters including max_tokens', async () => {
      const mockCompletion = {
        choices: [{ message: { content: 'Hello!' }, finish_reason: 'stop' }],
      };
      mockCreate.mockResolvedValueOnce(mockCompletion);

      const result = await openaiModule.streamCompletion({
        messages: [{ role: 'user', content: 'Hi' }],
        maxOutputTokens: 2048,
        temperature: 0.5,
      });

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: 'Hi' }],
          max_tokens: 2048,
          temperature: 0.5,
        }),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
      expect(result).toEqual(mockCompletion);
    });

    it('defaults maxOutputTokens to 4096', async () => {
      const mockCompletion = {
        choices: [{ message: { content: 'Response' }, finish_reason: 'stop' }],
      };
      mockCreate.mockResolvedValueOnce(mockCompletion);

      await openaiModule.streamCompletion({
        messages: [{ role: 'user', content: 'Test' }],
      });

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ max_tokens: 4096 }),
        expect.anything(),
      );
    });

    it('throws timeout error when request exceeds 30 seconds', async () => {
      vi.useFakeTimers();

      mockCreate.mockImplementationOnce((_params: any, options: { signal: AbortSignal }) => {
        return new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => {
            const error = new Error('Aborted');
            error.name = 'AbortError';
            reject(error);
          });
        });
      });

      const promise = openaiModule.streamCompletion({
        messages: [{ role: 'user', content: 'Slow request' }],
      });

      vi.advanceTimersByTime(30_001);

      await expect(promise).rejects.toThrow('AI service timed out after 30 seconds');
      vi.useRealTimers();
    });

    it('wraps OpenAI API errors with descriptive message', async () => {
      const OpenAI = await import('openai');
      const apiError = new (OpenAI as any).APIError('Rate limit exceeded', 429);
      mockCreate.mockRejectedValueOnce(apiError);

      await expect(
        openaiModule.streamCompletion({
          messages: [{ role: 'user', content: 'Test' }],
        }),
      ).rejects.toThrow('AI service error: Rate limit exceeded');
    });

    it('includes tools in request when provided', async () => {
      const mockCompletion = {
        choices: [{ message: { content: 'Here are some Pokémon' }, finish_reason: 'stop' }],
      };
      mockCreate.mockResolvedValueOnce(mockCompletion);

      const tools = [
        {
          type: 'function' as const,
          function: {
            name: 'get_pokemon',
            description: 'Fetch Pokémon data',
            parameters: { type: 'object', properties: {} },
          },
        },
      ];

      await openaiModule.streamCompletion({
        messages: [{ role: 'user', content: 'Build a team' }],
        tools,
      });

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ tools }),
        expect.anything(),
      );
    });
  });

  describe('wasTruncated', () => {
    it('returns true when finish_reason is "length"', () => {
      const completion = {
        choices: [{ message: { content: 'Truncated...' }, finish_reason: 'length' }],
      } as any;
      expect(openaiModule.wasTruncated(completion)).toBe(true);
    });

    it('returns false when finish_reason is "stop"', () => {
      const completion = {
        choices: [{ message: { content: 'Complete' }, finish_reason: 'stop' }],
      } as any;
      expect(openaiModule.wasTruncated(completion)).toBe(false);
    });
  });

  describe('getCompletionContent', () => {
    it('returns content as-is when not truncated', () => {
      const completion = {
        choices: [{ message: { content: 'Full response' }, finish_reason: 'stop' }],
      } as any;
      expect(openaiModule.getCompletionContent(completion)).toBe('Full response');
    });

    it('appends truncation notice when finish_reason is "length"', () => {
      const completion = {
        choices: [{ message: { content: 'Partial...' }, finish_reason: 'length' }],
      } as any;
      const result = openaiModule.getCompletionContent(completion);
      expect(result).toBe('Partial...\n\n[Response trimmed due to length constraints]');
    });

    it('returns empty string with no truncation when content is null', () => {
      const completion = {
        choices: [{ message: { content: null }, finish_reason: 'stop' }],
      } as any;
      expect(openaiModule.getCompletionContent(completion)).toBe('');
    });
  });

  describe('formatSSEStream', () => {
    it('sets proper SSE headers', async () => {
      // Create a mock async iterable stream
      async function* mockStream() {
        yield { choices: [{ delta: { content: 'Hello' }, finish_reason: null }] };
        yield { choices: [{ delta: { content: ' world' }, finish_reason: null }] };
        yield { choices: [{ delta: {}, finish_reason: 'stop' }] };
      }

      mockCreate.mockResolvedValueOnce(mockStream());

      const mockRes = {
        setHeader: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
      } as any;

      await openaiModule.formatSSEStream({ messages: [{ role: 'user', content: 'Hi' }] }, mockRes);

      expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream');
      expect(mockRes.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache');
      expect(mockRes.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive');
    });

    it('writes content chunks as SSE data events', async () => {
      async function* mockStream() {
        yield { choices: [{ delta: { content: 'Hello' }, finish_reason: null }] };
        yield { choices: [{ delta: { content: ' world' }, finish_reason: null }] };
        yield { choices: [{ delta: {}, finish_reason: 'stop' }] };
      }

      mockCreate.mockResolvedValueOnce(mockStream());

      const mockRes = {
        setHeader: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
      } as any;

      await openaiModule.formatSSEStream({ messages: [{ role: 'user', content: 'Hi' }] }, mockRes);

      expect(mockRes.write).toHaveBeenCalledWith(
        `data: ${JSON.stringify({ content: 'Hello' })}\n\n`,
      );
      expect(mockRes.write).toHaveBeenCalledWith(
        `data: ${JSON.stringify({ content: ' world' })}\n\n`,
      );
      expect(mockRes.write).toHaveBeenCalledWith(
        `data: ${JSON.stringify({ done: true, finish_reason: 'stop' })}\n\n`,
      );
      expect(mockRes.end).toHaveBeenCalled();
    });

    it('appends truncation notice when finish_reason is "length"', async () => {
      async function* mockStream() {
        yield { choices: [{ delta: { content: 'Partial response...' }, finish_reason: null }] };
        yield { choices: [{ delta: {}, finish_reason: 'length' }] };
      }

      mockCreate.mockResolvedValueOnce(mockStream());

      const mockRes = {
        setHeader: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
      } as any;

      await openaiModule.formatSSEStream(
        { messages: [{ role: 'user', content: 'Long request' }] },
        mockRes,
      );

      expect(mockRes.write).toHaveBeenCalledWith(
        `data: ${JSON.stringify({ content: '\n\n[Response trimmed due to length constraints]' })}\n\n`,
      );
    });
  });
});
