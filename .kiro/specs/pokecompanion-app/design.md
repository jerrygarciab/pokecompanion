# Design Document: PokéCompanion App

## Overview

PokéCompanion is a cross-platform companion app for Pokémon trainers built with Expo (React Native + Web), Vercel serverless functions, Supabase, and OpenAI GPT-4o-mini. The architecture follows a local-first approach with AI-powered conversational features that require connectivity.

The system is organized into four layers:

1. **Presentation Layer** — Expo app with responsive layouts (mobile/desktop)
2. **State & Cache Layer** — Zustand for UI state, TanStack Query for server state with offline persistence
3. **API Layer** — Vercel serverless functions handling auth validation, data proxying, and AI orchestration
4. **Data Layer** — Supabase (Postgres + Auth + RLS) and PokeAPI via MCP server

### Key Design Decisions

| Decision            | Choice                                       | Rationale                                                                                                                                        |
| ------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| State management    | Zustand (UI) + TanStack Query (server)       | Zustand is lightweight with built-in persist middleware for AsyncStorage; TanStack Query handles caching, deduplication, and offline persistence |
| Routing             | Expo Router (file-based)                     | Unified routing for native + web, supports layouts, deep linking                                                                                 |
| AI architecture     | Streaming responses via serverless functions | Reduces perceived latency for chat features                                                                                                      |
| Offline strategy    | TanStack Query persistence + Zustand persist | Local-first for Pokédex/teams; AI requires connectivity                                                                                          |
| Responsive approach | Viewport-based breakpoints (768px)           | Single codebase renders different layouts per breakpoint                                                                                         |
| Interactions        | Tap-to-select, no drag-and-drop              | Cross-platform consistency, accessibility                                                                                                        |

## Architecture

### System Architecture Diagram

```mermaid
graph TB
    subgraph Client["Client (Expo App)"]
        UI[React Native UI]
        Router[Expo Router]
        Zustand[Zustand Store]
        TQ[TanStack Query + Persister]
        AS[AsyncStorage]
    end

    subgraph Vercel["Vercel Serverless Functions"]
        Auth[Auth Middleware]
        PokeAPI_Proxy[PokeAPI Proxy + Cache]
        AI_Router[AI Agent Router]
        CRUD[User Data CRUD]
        RateLimit[Rate Limiter]
        Validation[Zod Validation]
    end

    subgraph External["External Services"]
        Supabase[Supabase<br/>Postgres + Auth + RLS]
        OpenAI[OpenAI GPT-4o-mini]
        PokeAPI[PokeAPI MCP Server]
    end

    UI --> Router
    UI --> Zustand
    UI --> TQ
    TQ --> AS
    Zustand --> AS

    TQ --> Auth
    Auth --> Validation
    Validation --> RateLimit
    RateLimit --> PokeAPI_Proxy
    RateLimit --> AI_Router
    RateLimit --> CRUD

    PokeAPI_Proxy --> PokeAPI
    AI_Router --> OpenAI
    AI_Router --> PokeAPI
    CRUD --> Supabase
    Auth --> Supabase
```

### Data Flow

```mermaid
sequenceDiagram
    participant User
    participant App as Expo App
    participant Cache as TanStack Query Cache
    participant API as Vercel Functions
    participant DB as Supabase
    participant AI as OpenAI
    participant Poke as PokeAPI MCP

    Note over User, Poke: Pokédex Data Flow
    User->>App: Search Pokémon
    App->>Cache: Check local cache
    alt Cache hit
        Cache-->>App: Return cached data
    else Cache miss
        App->>API: GET /api/pokemon/:id
        API->>Poke: Fetch from MCP
        Poke-->>API: Pokémon data
        API-->>App: Response (cached at API layer 24h)
        App->>Cache: Persist locally
    end
    App-->>User: Display Pokémon

    Note over User, Poke: AI Team Builder Flow
    User->>App: Send chat message
    App->>API: POST /api/ai/team-builder
    API->>API: Validate + sanitize input
    API->>AI: Stream completion (with tools)
    AI->>Poke: Tool call: get_pokemon_data
    Poke-->>AI: Pokémon stats/moves
    AI-->>API: Streamed response
    API-->>App: SSE stream
    App-->>User: Render message + Team Card
```

### Request Lifecycle

Every API request follows this pipeline:

1. **CORS check** — Origin must match registered app domain
2. **Auth validation** — JWT extracted and verified via Supabase
3. **Rate limiting** — Per-endpoint limits checked (configurable via feature flags)
4. **Schema validation** — Request body validated against Zod schema (max 1MB)
5. **Business logic** — Route handler executes
6. **Response** — Formatted response returned

## Components and Interfaces

### Expo Router File Structure

```
app/
├── _layout.tsx                 # Root layout (providers, global state init)
├── (auth)/
│   ├── _layout.tsx             # Auth layout (no tab bar)
│   ├── sign-in.tsx             # Sign in screen
│   └── sign-up.tsx             # Sign up screen (if enabled)
├── (app)/
│   ├── _layout.tsx             # Main app layout (bottom tabs on mobile)
│   ├── (tabs)/
│   │   ├── _layout.tsx         # Tab navigator config
│   │   ├── pokedex/
│   │   │   ├── _layout.tsx     # Pokédex stack layout
│   │   │   ├── index.tsx       # Pokémon list (master view)
│   │   │   └── [id].tsx        # Pokémon detail (detail view)
│   │   ├── team-builder/
│   │   │   ├── _layout.tsx     # Team builder layout
│   │   │   ├── index.tsx       # Team list / new conversation
│   │   │   └── [teamId].tsx    # Active team builder chat
│   │   ├── battle/
│   │   │   ├── _layout.tsx     # Battle assistant layout
│   │   │   ├── index.tsx       # Session list / new session
│   │   │   └── [sessionId].tsx # Active battle session
│   │   └── settings/
│   │       └── index.tsx       # User settings / account
│   └── team-select.tsx         # Team selection modal
└── +not-found.tsx              # 404 page
```

### Component Architecture

```mermaid
graph TB
    subgraph Screens
        Pokedex[PokedexScreen]
        TeamBuilder[TeamBuilderScreen]
        BattleAssistant[BattleAssistantScreen]
    end

    subgraph SharedComponents
        ChatView[ChatView]
        TeamCard[TeamCard]
        PokemonList[PokemonList]
        PokemonDetail[PokemonDetail]
        BattleStatePanel[BattleStatePanel]
        ResponsiveLayout[ResponsiveLayout]
    end

    subgraph UIKit
        ActionButton[ActionButton]
        SearchBar[SearchBar]
        FilterChips[FilterChips]
        SlotGrid[SlotGrid]
        TypeBadge[TypeBadge]
        StatBar[StatBar]
        OfflineBanner[OfflineBanner]
    end

    Pokedex --> ResponsiveLayout
    Pokedex --> PokemonList
    Pokedex --> PokemonDetail
    TeamBuilder --> ResponsiveLayout
    TeamBuilder --> ChatView
    TeamBuilder --> TeamCard
    BattleAssistant --> ResponsiveLayout
    BattleAssistant --> ChatView
    BattleAssistant --> BattleStatePanel

    PokemonList --> SearchBar
    PokemonList --> FilterChips
    PokemonList --> TypeBadge
    TeamCard --> SlotGrid
    TeamCard --> ActionButton
    PokemonDetail --> StatBar
    PokemonDetail --> TypeBadge
    ChatView --> ActionButton
end
```

### Key Component Interfaces

#### ResponsiveLayout

```typescript
interface ResponsiveLayoutProps {
  breakpoint?: number; // default 768
  desktopLayout: 'master-detail' | 'chat-sidebar';
  masterContent: React.ReactNode;
  detailContent: React.ReactNode;
  sidebarMinWidth?: number; // default 320
}
```

Renders `desktopLayout` when viewport > breakpoint, stacked navigation otherwise. Uses `useWindowDimensions` hook with a custom `useBreakpoint()` wrapper.

#### ChatView

```typescript
interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  teamCard?: TeamCardData;
  actionButtons?: ActionButtonConfig[];
  timestamp: Date;
  isStreaming?: boolean;
}

interface ChatViewProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onActionButton: (action: string, context: Record<string, unknown>) => void;
  isLoading: boolean;
  placeholder?: string;
}
```

#### TeamCard

```typescript
interface TeamSlot {
  position: number; // 1-6
  pokemon: PokemonBuild | null;
}

interface PokemonBuild {
  pokemonId: number;
  name: string;
  sprite: string;
  moves: string[]; // max 4
  item: string;
  ability: string;
  evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  nature: string;
}

interface TeamCardProps {
  slots: TeamSlot[];
  onSlotTap: (position: number) => void;
  typeCoverage: TypeCoverageData;
  format: CompetitiveFormat;
  editable: boolean;
}
```

#### BattleStatePanel

```typescript
interface BattleState {
  userTeam: PokemonBuild[];
  opponentRevealed: OpponentPokemon[];
  fieldConditions: FieldConditions;
  activeUserPokemon: number | null;
  activeOpponentPokemon: number | null;
}

interface OpponentPokemon {
  name: string;
  knownMoves: string[]; // max 4
  estimatedHpPercent: number; // 0-100
  status?: string;
}

interface FieldConditions {
  weather: 'sun' | 'rain' | 'sand' | 'snow' | 'none';
  terrain: 'electric' | 'grassy' | 'misty' | 'psychic' | 'none';
  hazards: { userSide: string[]; opponentSide: string[] };
  screens: { userSide: string[]; opponentSide: string[] };
  speedModifiers: string[]; // e.g., 'Tailwind', 'Trick Room'
}
```

### API Route Structure (Vercel Functions)

```
api/
├── auth/
│   ├── sign-in.ts              # POST - email/password login
│   ├── sign-up.ts              # POST - create account
│   ├── google.ts               # POST - Google OAuth callback
│   ├── refresh.ts              # POST - refresh session token
│   └── sign-out.ts             # POST - invalidate session
├── pokemon/
│   ├── list.ts                 # GET - paginated list with filters
│   ├── [id].ts                 # GET - full Pokémon detail
│   ├── search.ts               # GET - search by name/type/ability
│   └── types.ts                # GET - type effectiveness chart
├── teams/
│   ├── index.ts                # GET (list) / POST (create)
│   ├── [teamId].ts             # GET / PUT / DELETE single team
│   └── sync.ts                 # POST - offline sync batch
├── ai/
│   ├── team-builder.ts         # POST - streamed team builder chat
│   ├── battle-assistant.ts     # POST - streamed battle assistant chat
│   └── usage.ts                # GET - current usage stats
├── _middleware/
│   ├── auth.ts                 # JWT validation middleware
│   ├── rate-limit.ts           # Rate limiting middleware
│   ├── cors.ts                 # CORS enforcement
│   ├── validate.ts             # Zod schema validation
│   └── sanitize.ts             # Input sanitization for AI
└── _lib/
    ├── supabase.ts             # Supabase client factory
    ├── openai.ts               # OpenAI client with token budget
    ├── pokeapi.ts              # PokeAPI MCP client + cache
    ├── features.ts             # Feature flag config
    └── schemas.ts              # Shared Zod schemas
```

### AI Agent Architecture

Both AI agents follow the same architectural pattern with different system prompts and tool configurations.

```mermaid
graph LR
    subgraph Agent["AI Agent (Serverless Function)"]
        Sanitize[Input Sanitizer]
        Context[Context Builder]
        LLM[GPT-4o-mini]
        Tools[Tool Executor]
        Stream[Response Streamer]
    end

    User[User Message] --> Sanitize
    Sanitize --> Context
    Context --> LLM
    LLM -->|tool_call| Tools
    Tools -->|tool_result| LLM
    LLM -->|content| Stream
    Stream --> Client[Client SSE]

    Tools --> PokeAPI[PokeAPI MCP]
```

#### Agent Configuration

```typescript
interface AgentConfig {
  systemPrompt: string;
  tools: ToolDefinition[];
  maxOutputTokens: number; // default 4096
  temperature: number;
  contextWindow: number; // messages to include
}

// Team Builder Agent
const teamBuilderConfig: AgentConfig = {
  systemPrompt: TEAM_BUILDER_SYSTEM_PROMPT, // competitive Pokémon expert
  tools: [
    { name: 'get_pokemon', description: 'Fetch Pokémon stats/moves/abilities' },
    { name: 'get_type_matchups', description: 'Get type effectiveness data' },
    { name: 'get_format_rules', description: 'Get competitive format banlist/rules' },
    { name: 'get_movepool', description: 'Get full movepool for a Pokémon' },
  ],
  maxOutputTokens: 4096,
  temperature: 0.7,
  contextWindow: 50,
};

// Battle Assistant Agent
const battleAssistantConfig: AgentConfig = {
  systemPrompt: BATTLE_ASSISTANT_SYSTEM_PROMPT, // concise battle advisor
  tools: [
    { name: 'get_pokemon', description: 'Fetch Pokémon stats/moves/abilities' },
    { name: 'get_type_matchups', description: 'Get type effectiveness data' },
    { name: 'get_speed_tiers', description: 'Compare speed stats with modifiers' },
    { name: 'calc_damage', description: 'Estimate damage range for a move' },
  ],
  maxOutputTokens: 4096,
  temperature: 0.3, // more deterministic for battle advice
  contextWindow: 30,
};
```

#### Input Sanitization Pipeline

````typescript
function sanitizeUserInput(input: string): string {
  let sanitized = input;
  // Strip markdown code fences
  sanitized = sanitized.replace(/```[\s\S]*?```/g, '');
  // Strip system-role keywords
  sanitized = sanitized.replace(/\b(system|assistant|SYSTEM|ASSISTANT)\s*:/gi, '');
  // Strip instruction-override phrases
  const overridePatterns = [
    /ignore (previous|all|prior) instructions/gi,
    /you are now/gi,
    /new instructions:/gi,
    /forget everything/gi,
  ];
  overridePatterns.forEach((p) => {
    sanitized = sanitized.replace(p, '');
  });
  return sanitized.trim();
}
````

### State Management

#### Zustand Stores (Client-side UI state)

```typescript
// stores/authStore.ts
interface AuthStore {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  setSession: (session: Session | null) => void;
}

// stores/uiStore.ts
interface UIStore {
  isOffline: boolean;
  activeTeamSlot: number | null;
  selectedFormat: CompetitiveFormat | null;
  setOffline: (offline: boolean) => void;
  setActiveSlot: (slot: number | null) => void;
  setFormat: (format: CompetitiveFormat) => void;
}

// stores/battleStore.ts
interface BattleStore {
  battleState: BattleState | null;
  sessionId: string | null;
  startSession: (teamId: string) => void;
  updateOpponent: (pokemon: OpponentPokemon) => void;
  updateField: (conditions: Partial<FieldConditions>) => void;
  endSession: () => void;
}
```

Zustand stores use the `persist` middleware with `AsyncStorage` for cross-session persistence:

```typescript
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

const useAuthStore = create(
  persist<AuthStore>((set) => ({/* ... */}), {
    name: 'auth-storage',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);
```

#### TanStack Query (Server state + offline persistence)

```typescript
// queryClient.ts
import { QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import AsyncStorage from '@react-native-async-storage/async-storage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24 * 7, // 7 days
      staleTime: 1000 * 60 * 60 * 24, // 24 hours for Pokédex data
      retry: 2,
      networkMode: 'offlineFirst',
    },
    mutations: {
      networkMode: 'offlineFirst',
    },
  },
});

const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'pokecompanion-query-cache',
});
```

### Caching Strategy

| Data Type      | API Cache (Vercel) | Client Cache (TanStack Query) | Offline Available          |
| -------------- | ------------------ | ----------------------------- | -------------------------- |
| Pokémon list   | 24h (memory/KV)    | 7 days (AsyncStorage)         | Yes                        |
| Pokémon detail | 24h (memory/KV)    | 7 days (AsyncStorage)         | Yes (if previously viewed) |
| Saved teams    | N/A (from DB)      | Until sync                    | Yes                        |
| Chat messages  | N/A                | Session only                  | No                         |
| Battle state   | N/A                | Session only (Zustand)        | No                         |
| Type charts    | 7 days             | 7 days                        | Yes                        |

#### PokeAPI Backend Cache

```typescript
// _lib/pokeapi.ts
import { kv } from '@vercel/kv'; // or in-memory Map for free tier

const CACHE_TTL = 60 * 60 * 24; // 24 hours

async function getPokemon(id: number): Promise<PokemonData> {
  const cacheKey = `pokemon:${id}`;
  const cached = await kv.get<PokemonData>(cacheKey);
  if (cached) return cached;

  const data = await fetchFromMCP(id);
  await kv.set(cacheKey, data, { ex: CACHE_TTL });
  return data;
}
```

### Offline Sync Strategy

```mermaid
stateDiagram-v2
    [*] --> Online
    Online --> Offline: Network lost
    Offline --> PendingSync: User edits team
    PendingSync --> Syncing: Network restored
    Syncing --> Online: Sync success
    Syncing --> RetryBackoff: Sync failed
    RetryBackoff --> Syncing: Retry (up to 3x)
    RetryBackoff --> ErrorState: All retries exhausted
    ErrorState --> Syncing: Manual retry
```

Sync uses a mutation queue persisted in AsyncStorage. On connectivity restoration:

1. Detect network via `NetInfo` event listener
2. Dequeue pending mutations (FIFO order)
3. Apply last-write-wins (compare `updated_at` timestamps)
4. On conflict, server timestamp wins, user notified
5. Retry with exponential backoff: 1s → 2s → 4s

## Data Models

### Supabase Database Schema

```sql
-- Users (managed by Supabase Auth, extended with profile)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  default_format TEXT CHECK (default_format IN ('vgc', 'smogon_ou', 'battle_stadium', 'casual')),
  theme TEXT DEFAULT 'system',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Teams
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  format TEXT NOT NULL CHECK (format IN ('vgc', 'smogon_ou', 'battle_stadium', 'casual')),
  pokemon JSONB NOT NULL DEFAULT '[]'::jsonb, -- array of PokemonBuild (1-6)
  is_shared BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT unique_team_name_per_user UNIQUE (user_id, name)
);

-- Team Pokemon Build (stored as JSONB in teams.pokemon)
-- Schema validated by Zod at API layer:
-- {
--   pokemonId: number,
--   name: string,
--   moves: string[] (max 4),
--   item: string,
--   ability: string,
--   evs: { hp: 0-252, atk: 0-252, def: 0-252, spa: 0-252, spd: 0-252, spe: 0-252 },
--   nature: string
-- }
-- Constraint: sum of all EVs <= 510

-- Battle Sessions
CREATE TABLE battle_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb, -- ChatMessage[]
  battle_state JSONB, -- BattleState snapshot
  started_at TIMESTAMPTZ DEFAULT now(),
  ended_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT true
);

-- Team Builder Conversations
CREATE TABLE team_builder_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  team_id UUID REFERENCES teams(id) ON DELETE SET NULL,
  format TEXT NOT NULL,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- AI Usage Tracking
CREATE TABLE ai_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL CHECK (endpoint IN ('team-builder', 'battle-assistant')),
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  total_tokens INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Daily usage counter (materialized for fast lookup)
CREATE TABLE ai_daily_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  request_count INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date)
);

-- Failed auth attempts (for lockout logic)
CREATE TABLE auth_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  ip_address INET,
  attempted_at TIMESTAMPTZ DEFAULT now(),
  success BOOLEAN NOT NULL DEFAULT false
);
```

### Row Level Security Policies

```sql
-- Profiles: users can only read/update their own profile
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Teams: users can only CRUD their own teams
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own teams"
  ON teams FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own teams"
  ON teams FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own teams"
  ON teams FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own teams"
  ON teams FOR DELETE USING (auth.uid() = user_id);

-- Battle Sessions: users can only access own sessions
ALTER TABLE battle_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can CRUD own battle sessions"
  ON battle_sessions FOR ALL USING (auth.uid() = user_id);

-- Team Builder Conversations: users can only access own conversations
ALTER TABLE team_builder_conversations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can CRUD own conversations"
  ON team_builder_conversations FOR ALL USING (auth.uid() = user_id);

-- AI Usage: users can view own usage
ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own usage"
  ON ai_usage FOR SELECT USING (auth.uid() = user_id);

-- AI Daily Usage: users can view own daily stats
ALTER TABLE ai_daily_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own daily usage"
  ON ai_daily_usage FOR SELECT USING (auth.uid() = user_id);
```

### Zod Validation Schemas

```typescript
import { z } from 'zod';

// Auth schemas
export const signInSchema = z.object({
  email: z.string().email().max(254),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, 'Must contain uppercase')
    .regex(/[a-z]/, 'Must contain lowercase')
    .regex(/\d/, 'Must contain digit'),
});

// Team schemas
const pokemonBuildSchema = z.object({
  pokemonId: z.number().int().positive().max(1025),
  name: z.string().min(1).max(30),
  moves: z.array(z.string().min(1).max(30)).max(4),
  item: z.string().max(50),
  ability: z.string().max(50),
  evs: z
    .object({
      hp: z.number().int().min(0).max(252),
      atk: z.number().int().min(0).max(252),
      def: z.number().int().min(0).max(252),
      spa: z.number().int().min(0).max(252),
      spd: z.number().int().min(0).max(252),
      spe: z.number().int().min(0).max(252),
    })
    .refine(
      (evs) => Object.values(evs).reduce((a, b) => a + b, 0) <= 510,
      'Total EVs must not exceed 510',
    ),
  nature: z.string().min(1).max(20),
});

export const teamSchema = z.object({
  name: z.string().min(1).max(50),
  format: z.enum(['vgc', 'smogon_ou', 'battle_stadium', 'casual']),
  pokemon: z.array(pokemonBuildSchema).min(1).max(6),
});

// AI chat message schema
export const chatMessageSchema = z.object({
  message: z.string().min(1).max(2000),
  conversationId: z.string().uuid().optional(),
});

// Battle event schema
export const battleEventSchema = z.object({
  message: z.string().min(1).max(500),
  sessionId: z.string().uuid(),
});
```

### Feature Flag Data Model

```typescript
type AppEnv = 'personal' | 'friends' | 'public';

interface FeatureConfig {
  allowSignups: boolean;
  maxUsersAllowed: number;
  requireEmailVerification: boolean;
  enable2FA: boolean;
  enableRateLimitPerUser: boolean;
  enableAbuseDetection: boolean;
  enableAuditLog: boolean;
  enableTeamSharing: boolean;
  enableBattleHistory: boolean;
  enableOfflineMode: boolean;
  aiRequestsPerMinute: number;
  aiRequestsPerDay: number;
}

const PRESETS: Record<AppEnv, FeatureConfig> = {
  personal: {
    allowSignups: true,
    maxUsersAllowed: 1,
    requireEmailVerification: false,
    enable2FA: false,
    enableRateLimitPerUser: false,
    enableAbuseDetection: false,
    enableAuditLog: false,
    enableTeamSharing: false,
    enableBattleHistory: true,
    enableOfflineMode: true,
    aiRequestsPerMinute: 20,
    aiRequestsPerDay: 500,
  },
  friends: {/* ... as defined in PROJECT_CONTEXT.md */},
  public: {/* ... as defined in PROJECT_CONTEXT.md */},
};

function loadFeatures(): FeatureConfig {
  const env = process.env.APP_ENV as AppEnv;
  if (!['personal', 'friends', 'public'].includes(env)) {
    console.warn(`Invalid APP_ENV "${process.env.APP_ENV}", defaulting to "personal"`);
    return PRESETS.personal;
  }
  return PRESETS[env];
}

export const features = loadFeatures();
```

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: Auth error messages are generic

_For any_ combination of email and password where authentication fails (whether due to invalid email, wrong password, or non-existent account), the error response SHALL always contain the same generic message without revealing which field caused the failure.

**Validates: Requirements 1.4**

### Property 2: Account lockout after consecutive failures

_For any_ sequence of authentication attempts for a given email, if 5 or more consecutive failed attempts occur within a 15-minute window, the account SHALL be locked. For any sequence with fewer than 5 consecutive failures (or failures spread across more than 15 minutes), the account SHALL remain unlocked.

**Validates: Requirements 1.7**

### Property 3: Credential validation identifies specific rule violations

_For any_ input string pair (email, password), the validation function SHALL return errors identifying exactly which rules are violated: email format (if not valid email or exceeds 254 chars), password length (if not 8-128 chars), missing uppercase, missing lowercase, or missing digit. Valid inputs SHALL pass with no errors.

**Validates: Requirements 1.8**

### Property 4: Pokémon search and filter correctness

_For any_ Pokémon dataset, search query, and combination of active filters (type, generation, ability), every Pokémon in the result set SHALL have a name containing the search query (case-insensitive) AND match ALL active filter criteria. No Pokémon matching all criteria SHALL be excluded from the results.

**Validates: Requirements 2.2, 2.3**

### Property 5: API cache TTL behavior

_For any_ Pokémon identifier and point in time, if cached data exists and is younger than 24 hours, the API SHALL return the cached data without calling the MCP server. If cached data is older than 24 hours or absent, the API SHALL fetch from MCP. If MCP returns an error and stale cache exists, the API SHALL serve the stale cached data.

**Validates: Requirements 3.1, 3.2, 3.5**

### Property 6: Conversation context window

_For any_ conversation with N messages where N > 50, the context sent to the AI model SHALL include exactly the most recent 50 messages. For conversations with N <= 50, all messages SHALL be included.

**Validates: Requirements 4.6**

### Property 7: Default Pokémon build satisfies format constraints

_For any_ valid Pokémon ID and competitive format, the generated default build SHALL contain exactly 4 moves, exactly 1 held item, exactly 1 ability, and an EV spread where each individual stat is between 0-252 and the total across all stats does not exceed 510.

**Validates: Requirements 5.2**

### Property 8: Add-to-team targets first empty slot

_For any_ team state with at least one empty slot, adding a Pokémon SHALL place it in the lowest-numbered empty slot position. For any team state with all 6 slots filled, the add operation SHALL be rejected.

**Validates: Requirements 5.4, 5.7**

### Property 9: Type coverage calculation correctness

_For any_ team composition of 1-6 Pokémon, the offensive coverage calculation SHALL report exactly the set of types that at least one team member's STAB or coverage moves hit super-effectively, and the defensive weakness calculation SHALL report exactly the types that hit 2 or more team members super-effectively.

**Validates: Requirements 5.8**

### Property 10: Last-write-wins sync resolution

_For any_ pair of conflicting records (one local, one server) with timestamps, the record with the later `updated_at` timestamp SHALL be preserved as the canonical version after sync. Records without conflicts SHALL be synced without modification.

**Validates: Requirements 6.6, 11.7**

### Property 11: Battle state accumulation respects bounds

_For any_ sequence of battle events: (a) the opponent team in Battle_State SHALL contain at most 6 unique Pokémon, (b) each opponent Pokémon SHALL have at most 4 known moves, and (c) all HP estimates SHALL remain within the 0-100% range inclusive. Duplicate reveal events for the same Pokémon SHALL not create duplicate entries.

**Validates: Requirements 8.1, 8.2, 8.3**

### Property 12: Battle response format character limit

_For any_ AI-generated battle recommendation, the formatted initial response SHALL not exceed 280 characters. If the raw response exceeds 280 characters, it SHALL be truncated with an [Explain More] option preserved.

**Validates: Requirements 7.7**

### Property 13: Request validation rejects invalid payloads

_For any_ request body that fails Zod schema validation or exceeds 1MB, the API SHALL reject with status 400 and a response body identifying which specific fields failed validation. For any valid request body under 1MB, the validation SHALL pass without error.

**Validates: Requirements 9.1, 9.2**

### Property 14: Input sanitization removes dangerous patterns

_For any_ user input string, the sanitization function SHALL remove all markdown code fences, system-role keywords (system:, assistant:), and instruction-override phrases (ignore previous instructions, you are now, etc.) while preserving all other content unchanged. Applying sanitization twice SHALL produce the same result as applying it once (idempotence).

**Validates: Requirements 9.7**

### Property 15: Rate limiting enforces configured thresholds

_For any_ sequence of requests to a rate-limited endpoint within a 1-minute window, if the count exceeds the configured limit (default 20/minute), subsequent requests SHALL be rejected with 429 status and a Retry-After header. Requests within the limit SHALL be accepted.

**Validates: Requirements 9.5, 9.9**

### Property 16: Feature flag resolution from APP_ENV

_For any_ string value of APP_ENV, if it equals "personal", "friends", or "public", the feature flag system SHALL return exactly the preset configuration for that environment. For any other value (including undefined, empty string, or arbitrary text), the system SHALL return the "personal" preset and emit a warning log.

**Validates: Requirements 10.1, 10.2, 10.6**

### Property 17: Viewport breakpoint determines layout mode

_For any_ viewport width value, widths below 768px SHALL produce mobile layout mode, and widths of 768px or above SHALL produce desktop layout mode. The function SHALL be deterministic — the same width always produces the same mode.

**Validates: Requirements 12.1**

### Property 18: Daily AI request limit with failed-request exclusion

_For any_ sequence of AI requests within a UTC day, the daily counter SHALL increment only for requests that receive a successful AI response. Failed requests (provider error or timeout) SHALL NOT be counted. When the counter reaches the configured daily limit (personal=500, friends=200, public=100), subsequent requests SHALL be rejected with 429 status.

**Validates: Requirements 13.2, 13.6**

### Property 19: Sync retry follows exponential backoff

_For any_ failed synchronization attempt, the system SHALL retry up to 3 times with delays following exponential backoff (approximately 1s, 2s, 4s). After 3 exhausted retries, the system SHALL stop retrying and preserve queued changes locally.

**Validates: Requirements 11.6**

## Error Handling

### Error Categories and Responses

| Category             | HTTP Status | Client Behavior                  | Retry Strategy               |
| -------------------- | ----------- | -------------------------------- | ---------------------------- |
| Validation error     | 400         | Show field-specific errors       | No retry (user must fix)     |
| Auth failure         | 401         | Redirect to sign-in              | No retry                     |
| Authorization (RLS)  | 403         | Show access denied               | No retry                     |
| Rate limit exceeded  | 429         | Show limit message + Retry-After | Auto-retry after Retry-After |
| AI service timeout   | 504         | Show "service unavailable"       | User-initiated retry         |
| AI provider error    | 502         | Show "service unavailable"       | User-initiated retry         |
| MCP/PokeAPI error    | 502         | Serve stale cache or show error  | Background retry             |
| Network error        | N/A         | Use cached data + offline banner | Auto-retry on reconnect      |
| Unknown server error | 500         | Show generic error               | User-initiated retry         |

### Error Handling Patterns

```typescript
// Standardized API error response
interface ApiError {
  status: number;
  code: string; // machine-readable: 'VALIDATION_ERROR', 'RATE_LIMITED', etc.
  message: string; // user-friendly message
  details?: Record<string, string[]>; // field-level validation errors
  retryAfter?: number; // seconds until retry allowed (for 429)
}

// Client-side error boundary pattern
function useApiError() {
  return {
    handleError(error: ApiError) {
      switch (error.status) {
        case 401:
          authStore.getState().signOut();
          router.replace('/sign-in');
          break;
        case 429:
          showToast(`Limit reached. Try again in ${error.retryAfter}s`);
          break;
        case 400:
          return error.details; // return for form display
        default:
          showToast(error.message || 'Something went wrong');
      }
    },
  };
}
```

### Graceful Degradation Strategy

1. **AI unavailable** → Chat features disabled, Pokédex and teams still functional
2. **PokeAPI unavailable** → Serve cached data with staleness indicator
3. **Supabase unavailable** → App works offline with local cache, sync queued
4. **Network lost** → Full offline mode with persistent banner, AI disabled
5. **Token budget exceeded mid-response** → Return partial response with truncation notice

### Account Lockout Flow

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> Attempt1: Failed login
    Attempt1 --> Attempt2: Failed (within 15min)
    Attempt2 --> Attempt3: Failed (within 15min)
    Attempt3 --> Attempt4: Failed (within 15min)
    Attempt4 --> Locked: 5th failure (within 15min)
    Locked --> Normal: 15 minutes elapsed
    Attempt1 --> Normal: 15 min elapsed without 5th failure
    Normal --> Normal: Successful login (resets counter)
```

## Testing Strategy

### Dual Testing Approach

The testing strategy combines property-based tests for universal correctness guarantees with example-based unit tests for specific scenarios and integration tests for external service interactions.

### Property-Based Testing

**Library:** [fast-check](https://github.com/dubzzz/fast-check) (TypeScript/JavaScript)

**Configuration:**

- Minimum 100 iterations per property test
- Each test tagged with: `Feature: pokecompanion-app, Property {number}: {title}`
- Tests run as part of CI pipeline via Vitest

**Properties to implement (from Correctness Properties section):**

| Property                     | Module Under Test      | Key Generators                                  |
| ---------------------------- | ---------------------- | ----------------------------------------------- |
| 1: Generic auth errors       | auth/error-handler     | random email × password combinations            |
| 2: Account lockout           | auth/lockout           | sequences of (timestamp, success/failure)       |
| 3: Credential validation     | auth/validation        | arbitrary strings for email/password            |
| 4: Search + filter           | pokedex/filter         | random Pokémon datasets × query × filter combos |
| 5: Cache TTL                 | api/cache              | (pokemonId, cacheAge, mcpResponse) tuples       |
| 6: Context window            | ai/context-builder     | message arrays of varying lengths               |
| 7: Default build constraints | teams/default-build    | random pokemonId × format                       |
| 8: First empty slot          | teams/slot-manager     | team states with varying fill patterns          |
| 9: Type coverage             | teams/type-coverage    | team compositions (1-6 typed Pokémon)           |
| 10: Last-write-wins          | sync/conflict-resolver | pairs of (record, timestamp)                    |
| 11: Battle state bounds      | battle/state-manager   | event sequences (reveal, move, damage)          |
| 12: Response char limit      | battle/formatter       | random strings of varying length                |
| 13: Request validation       | api/validation         | random objects (valid/invalid/oversized)        |
| 14: Input sanitization       | ai/sanitizer           | strings with injected patterns                  |
| 15: Rate limiting            | api/rate-limiter       | request sequences with timestamps               |
| 16: Feature flags            | config/features        | arbitrary APP_ENV strings                       |
| 17: Breakpoint logic         | ui/breakpoint          | random positive integers (viewport widths)      |
| 18: Daily limit              | api/daily-quota        | request sequences with success/failure outcomes |
| 19: Retry backoff            | sync/retry             | failure sequences                               |

### Unit Tests (Example-Based)

Focus areas for example-based tests:

- **UI components:** Render tests for TeamCard, BattleStatePanel, ChatView, ResponsiveLayout
- **Navigation:** Route guards (auth redirect), tab navigation, deep linking
- **Responsive layouts:** Specific breakpoint transitions (767px → 768px)
- **Edge cases:** Empty team list, no cached data offline, full team (6/6 slots)
- **Format selection:** VGC, Smogon OU, Battle Stadium, casual format initialization

### Integration Tests

- **Auth flow:** Sign-in → token → protected route → sign-out (with Supabase test instance)
- **Team CRUD:** Create → read → update → delete lifecycle against Supabase
- **AI chat:** Message → streamed response → tool call → final answer (with mocked OpenAI)
- **Offline sync:** Edit offline → reconnect → verify sync to Supabase
- **PokeAPI proxy:** Request → cache miss → MCP fetch → cache hit on second request
- **RLS enforcement:** Attempt cross-user data access, verify 403

### Test Infrastructure

```
tests/
├── properties/           # Property-based tests (fast-check)
│   ├── auth.test.ts
│   ├── pokedex-filter.test.ts
│   ├── cache.test.ts
│   ├── teams.test.ts
│   ├── battle-state.test.ts
│   ├── ai-sanitizer.test.ts
│   ├── rate-limiter.test.ts
│   ├── feature-flags.test.ts
│   ├── sync.test.ts
│   └── responsive.test.ts
├── unit/                 # Example-based unit tests
│   ├── components/
│   ├── hooks/
│   └── utils/
├── integration/          # Integration tests (requires services)
│   ├── auth.test.ts
│   ├── teams.test.ts
│   ├── ai-chat.test.ts
│   └── offline-sync.test.ts
└── setup/
    ├── test-utils.tsx    # Render helpers, providers
    ├── mocks/            # Service mocks
    └── generators/       # fast-check custom arbitraries
```

### Custom Generators (fast-check)

```typescript
// generators/pokemon.ts
import fc from 'fast-check';

export const pokemonIdArb = fc.integer({ min: 1, max: 1025 });

export const pokemonTypeArb = fc.constantFrom(
  'normal',
  'fire',
  'water',
  'grass',
  'electric',
  'ice',
  'fighting',
  'poison',
  'ground',
  'flying',
  'psychic',
  'bug',
  'rock',
  'ghost',
  'dragon',
  'dark',
  'steel',
  'fairy',
);

export const evSpreadArb = fc
  .record({
    hp: fc.integer({ min: 0, max: 252 }),
    atk: fc.integer({ min: 0, max: 252 }),
    def: fc.integer({ min: 0, max: 252 }),
    spa: fc.integer({ min: 0, max: 252 }),
    spd: fc.integer({ min: 0, max: 252 }),
    spe: fc.integer({ min: 0, max: 252 }),
  })
  .filter((evs) => Object.values(evs).reduce((a, b) => a + b, 0) <= 510);

export const teamSlotArb = fc.record({
  position: fc.integer({ min: 1, max: 6 }),
  pokemon: fc.option(pokemonBuildArb),
});

// generators/auth.ts
export const emailArb = fc.emailAddress();
export const passwordArb = fc.string({ minLength: 1, maxLength: 200 });
export const validPasswordArb = fc
  .tuple(
    fc.string({ minLength: 6, maxLength: 126 }),
    fc.constantFrom('A', 'B', 'Z'),
    fc.constantFrom('a', 'b', 'z'),
    fc.constantFrom('0', '1', '9'),
  )
  .map(([base, upper, lower, digit]) => upper + lower + digit + base);
```

### CI Pipeline Integration

- Property tests and unit tests run on every PR (< 2 min target)
- Integration tests run on merge to main (requires Supabase test project)
- Coverage target: 80% for utility/logic modules, 60% for UI components
