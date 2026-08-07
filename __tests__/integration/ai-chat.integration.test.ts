import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Integration tests for AI chat flow.
 * Tests end-to-end: message → streamed response → tool call → final answer (mocked OpenAI).
 *
 * Validates: Requirements 4.2, 7.3
 */

// --- Mocks ---

// Mock OpenAI
vi.mock('openai', () => {
  const mockCreate = vi.fn();
  class MockOpenAI {
    chat = { completions: { create: mockCreate } };
    constructor() {
      // no-op
    }
  }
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

// Mock Supabase
vi.mock('../../api/_lib/supabase', () => {
  const mockFrom = vi.fn();
  return {
    supabaseAdmin: {
      from: mockFrom,
      auth: {
        getUser: vi.fn(),
      },
    },
  };
});

// Mock features
vi.mock('../../api/_lib/features', () => ({
  features: {
    aiRequestsPerMinute: 20,
    aiRequestsPerDay: 500,
    enableRateLimitPerUser: true,
  },
}));

// Set required env vars before importing modules
process.env.OPENAI_API_KEY = 'test-key-123';
process.env.ALLOWED_ORIGIN = 'https://pokecompanion.app';

// --- Helpers ---

function createMockRequest(overrides: Partial<any> = {}): any {
  return {
    method: 'POST',
    headers: {
      origin: 'https://pokecompanion.app',
      authorization: 'Bearer valid-test-token',
      ...overrides.headers,
    },
    body: overrides.body ?? { message: 'Help me build a team for VGC' },
    ...overrides,
  };
}

function createMockResponse(): any {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
    chunks: [] as string[],
    ended: false,
    headersSent: false,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      res.headers[name.toLowerCase()] = value;
      return res;
    },
    json(data: any) {
      res.body = data;
      res.headersSent = true;
      return res;
    },
    write(chunk: string) {
      res.chunks.push(chunk);
      res.headersSent = true;
      return true;
    },
    end() {
      res.ended = true;
      return res;
    },
  };
  return res;
}

function createMockUser() {
  return {
    id: 'user-123-abc',
    email: 'trainer@example.com',
    aud: 'authenticated',
    created_at: '2024-01-01T00:00:00Z',
  };
}

// --- Tests ---

describe('AI Chat Integration Flow', () => {
  let supabaseMock: any;
  let openaiMockCreate: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.resetModules();

    process.env.OPENAI_API_KEY = 'test-key-123';
    process.env.ALLOWED_ORIGIN = 'https://pokecompanion.app';

    // Re-import fresh modules
    const supabaseModule = await import('../../api/_lib/supabase');
    supabaseMock = supabaseModule.supabaseAdmin;

    const openaiModule = await import('../../api/_lib/openai');
    openaiMockCreate = (openaiModule.openaiClient as any).chat.completions.create;
    openaiMockCreate.mockReset();

    // Default: auth succeeds
    supabaseMock.auth.getUser.mockResolvedValue({
      data: { user: createMockUser() },
      error: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Team Builder route: message → streamed SSE response → done', () => {
    it('processes a valid message through the full pipeline and streams SSE chunks', async () => {
      // Mock daily usage check: allowed
      const selectMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { request_count: 5 },
              error: null,
            }),
          }),
        }),
      });

      // Mock conversation load (existing conversation)
      const conversationSelectMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                messages: [
                  { role: 'user', content: 'I want to play VGC' },
                  { role: 'assistant', content: 'Great choice! Let me help you build a VGC team.' },
                ],
              },
              error: null,
            }),
          }),
        }),
      });

      // Mock recording usage (rpc + update)
      const rpcMock = vi.fn().mockResolvedValue({ error: null });

      // Mock conversation update
      const updateMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      });

      // Mock insert for ai_usage log
      const insertMock = vi.fn().mockResolvedValue({ error: null });

      // Setup supabase.from() to return different mocks based on table name
      let fromCallCount = 0;
      supabaseMock.from.mockImplementation((table: string) => {
        if (table === 'ai_daily_usage') {
          return { select: selectMock };
        }
        if (table === 'team_builder_conversations') {
          fromCallCount++;
          if (fromCallCount <= 1) {
            return { select: conversationSelectMock };
          }
          return { update: updateMock };
        }
        if (table === 'ai_usage') {
          return { insert: insertMock };
        }
        return { select: vi.fn(), insert: vi.fn(), update: vi.fn() };
      });

      supabaseMock.rpc = rpcMock;

      // Mock OpenAI streaming response (SSE stream)
      async function* mockStream() {
        yield { choices: [{ delta: { content: 'I recommend ' }, finish_reason: null }] };
        yield { choices: [{ delta: { content: 'Flutter Mane' }, finish_reason: null }] };
        yield { choices: [{ delta: { content: ' for your team.' }, finish_reason: null }] };
        yield { choices: [{ delta: {}, finish_reason: 'stop' }] };
      }
      openaiMockCreate.mockResolvedValueOnce(mockStream());

      // Import handler
      const { default: handler } = await import('../../api/ai/team-builder');

      const req = createMockRequest({
        body: {
          message: 'Suggest a special attacker for my VGC team',
          conversationId: '550e8400-e29b-41d4-a716-446655440000',
        },
      });
      const res = createMockResponse();

      await handler(req, res);

      // Verify SSE headers were set
      expect(res.headers['content-type']).toBe('text/event-stream');
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.headers['connection']).toBe('keep-alive');

      // Verify chunks were written
      expect(res.chunks.length).toBeGreaterThan(0);

      // Verify content chunks are SSE formatted
      const contentChunks = res.chunks.filter((c: string) => {
        const parsed = JSON.parse(c.replace('data: ', '').trim());
        return parsed.content;
      });
      expect(contentChunks.length).toBe(3);

      // Verify done signal was sent
      const doneChunk = res.chunks.find((c: string) => {
        const parsed = JSON.parse(c.replace('data: ', '').trim());
        return parsed.done === true;
      });
      expect(doneChunk).toBeDefined();

      // Verify stream ended
      expect(res.ended).toBe(true);
    });
  });

  describe('Battle Assistant route: message → streamed response with tool calls → final answer', () => {
    it('processes a battle message and streams response including tool call data', async () => {
      // Mock daily usage: allowed
      const selectMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { request_count: 2 },
              error: null,
            }),
          }),
        }),
      });

      // Mock battle session load
      const sessionSelectMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                messages: [
                  { role: 'user', content: 'Opponent sent out Garchomp' },
                  { role: 'assistant', content: 'Noted. Garchomp is a Dragon/Ground type.' },
                ],
              },
              error: null,
            }),
          }),
        }),
      });

      // Mock session update
      const updateMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockResolvedValue({ error: null }),
        }),
      });

      // Mock AI usage recording
      const rpcMock = vi.fn().mockResolvedValue({ error: null });
      const insertMock = vi.fn().mockResolvedValue({ error: null });

      supabaseMock.from.mockImplementation((table: string) => {
        if (table === 'ai_daily_usage') {
          return { select: selectMock };
        }
        if (table === 'battle_sessions') {
          // First call is select, second is update
          return { select: sessionSelectMock, update: updateMock };
        }
        if (table === 'ai_usage') {
          return { insert: insertMock };
        }
        return { select: vi.fn(), insert: vi.fn(), update: vi.fn() };
      });

      supabaseMock.rpc = rpcMock;

      // Mock OpenAI streaming with tool calls
      async function* mockStream() {
        // First chunk: tool call
        yield {
          choices: [
            {
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: 'call_abc123',
                    type: 'function',
                    function: {
                      name: 'get_type_matchups',
                      arguments: '{"types":["dragon","ground"]}',
                    },
                  },
                ],
              },
              finish_reason: null,
            },
          ],
        };
        // Content chunks (after tool resolution)
        yield { choices: [{ delta: { content: 'Use Ice Beam. ' }, finish_reason: null }] };
        yield { choices: [{ delta: { content: '4x effective.' }, finish_reason: null }] };
        yield { choices: [{ delta: {}, finish_reason: 'stop' }] };
      }
      openaiMockCreate.mockResolvedValueOnce(mockStream());

      const { default: handler } = await import('../../api/ai/battle-assistant');

      const req = createMockRequest({
        body: {
          message: 'What should I use against Garchomp?',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
        },
      });
      const res = createMockResponse();

      await handler(req, res);

      // Verify SSE headers
      expect(res.headers['content-type']).toBe('text/event-stream');

      // Verify tool_calls chunk was streamed
      const toolCallChunk = res.chunks.find((c: string) => {
        const parsed = JSON.parse(c.replace('data: ', '').trim());
        return parsed.tool_calls;
      });
      expect(toolCallChunk).toBeDefined();

      // Verify content chunks were streamed
      const contentChunks = res.chunks.filter((c: string) => {
        const parsed = JSON.parse(c.replace('data: ', '').trim());
        return parsed.content;
      });
      expect(contentChunks.length).toBe(2);

      // Verify done signal
      const doneChunk = res.chunks.find((c: string) => {
        const parsed = JSON.parse(c.replace('data: ', '').trim());
        return parsed.done === true;
      });
      expect(doneChunk).toBeDefined();

      expect(res.ended).toBe(true);
    });
  });

  describe('Daily limit exceeded → 429 response', () => {
    it('returns 429 with reset time when daily AI request limit is exceeded', async () => {
      // Mock daily usage: limit exceeded
      const selectMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { request_count: 500 },
              error: null,
            }),
          }),
        }),
      });

      supabaseMock.from.mockImplementation((table: string) => {
        if (table === 'ai_daily_usage') {
          return { select: selectMock };
        }
        return { select: vi.fn(), insert: vi.fn(), update: vi.fn() };
      });

      const { default: handler } = await import('../../api/ai/team-builder');

      const req = createMockRequest({
        body: {
          message: 'Another team suggestion please',
          conversationId: '550e8400-e29b-41d4-a716-446655440000',
        },
      });
      const res = createMockResponse();

      await handler(req, res);

      // Verify 429 status
      expect(res.statusCode).toBe(429);

      // Verify response body contains limit info
      expect(res.body.error).toBe('Daily AI request limit reached');
      expect(res.body.resetAt).toBeDefined();
      expect(res.body.message).toContain('daily AI request limit');

      // Verify Retry-After header is set
      expect(res.headers['retry-after']).toBeDefined();
      const retryAfter = parseInt(res.headers['retry-after'], 10);
      expect(retryAfter).toBeGreaterThan(0);

      // OpenAI should NOT have been called
      expect(openaiMockCreate).not.toHaveBeenCalled();
    });

    it('returns 429 for battle assistant when daily limit exceeded', async () => {
      // Mock daily usage: limit exceeded
      const selectMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { request_count: 500 },
              error: null,
            }),
          }),
        }),
      });

      supabaseMock.from.mockImplementation((table: string) => {
        if (table === 'ai_daily_usage') {
          return { select: selectMock };
        }
        return { select: vi.fn(), insert: vi.fn(), update: vi.fn() };
      });

      const { default: handler } = await import('../../api/ai/battle-assistant');

      const req = createMockRequest({
        body: {
          message: 'What move should I use?',
          sessionId: '550e8400-e29b-41d4-a716-446655440000',
        },
      });
      const res = createMockResponse();

      await handler(req, res);

      expect(res.statusCode).toBe(429);
      expect(res.body.error).toBe('Daily AI request limit reached');
      expect(openaiMockCreate).not.toHaveBeenCalled();
    });
  });

  describe('Invalid input → 400 validation error', () => {
    it('returns 400 for team builder when message is empty', async () => {
      const { default: handler } = await import('../../api/ai/team-builder');

      const req = createMockRequest({
        body: { message: '' },
      });
      const res = createMockResponse();

      await handler(req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.details).toBeDefined();
    });

    it('returns 400 for team builder when message exceeds max length', async () => {
      const { default: handler } = await import('../../api/ai/team-builder');

      const req = createMockRequest({
        body: { message: 'x'.repeat(2001) },
      });
      const res = createMockResponse();

      await handler(req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.details).toBeDefined();
    });

    it('returns 400 for battle assistant when sessionId is missing', async () => {
      const { default: handler } = await import('../../api/ai/battle-assistant');

      const req = createMockRequest({
        body: { message: 'What move should I use?' },
      });
      const res = createMockResponse();

      await handler(req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.details).toBeDefined();
    });

    it('returns 400 for battle assistant when sessionId is not a valid UUID', async () => {
      const { default: handler } = await import('../../api/ai/battle-assistant');

      const req = createMockRequest({
        body: { message: 'What move?', sessionId: 'not-a-uuid' },
      });
      const res = createMockResponse();

      await handler(req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.details).toBeDefined();
    });

    it('returns 400 for battle assistant when message is empty', async () => {
      const { default: handler } = await import('../../api/ai/battle-assistant');

      const req = createMockRequest({
        body: { message: '', sessionId: '550e8400-e29b-41d4-a716-446655440000' },
      });
      const res = createMockResponse();

      await handler(req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });
  });
});
