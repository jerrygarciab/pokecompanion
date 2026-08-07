# Implementation Plan: PokéCompanion App

## Overview

This plan implements a cross-platform Pokémon companion app built with Expo (React Native + Web), Vercel serverless functions, Supabase, and OpenAI GPT-4o-mini. Tasks are ordered by dependency — infrastructure first, then core features, then integration. TypeScript is used throughout.

## Tasks

- [x] 1. Project scaffolding and core configuration
  - [x] 1.1 Initialize Expo project with Expo Router and configure web/native targets
    - Create Expo project with `expo-router` file-based routing
    - Configure `app.json` / `app.config.ts` for iOS, Android, and Web
    - Set up `tsconfig.json` with strict mode
    - Install core dependencies: `zustand`, `@tanstack/react-query`, `zod`, `expo-router`
    - Create the file-based routing structure: `app/_layout.tsx`, `app/(auth)/`, `app/(app)/(tabs)/`
    - _Requirements: 12.1, 12.3_

  - [x] 1.2 Set up Vercel serverless function project structure
    - Create `api/` directory with route structure matching the design
    - Create `api/_middleware/` and `api/_lib/` directories
    - Configure `vercel.json` for serverless function routes
    - Install backend dependencies: `zod`, `@supabase/supabase-js`, `openai`
    - _Requirements: 9.1, 9.6_

  - [x] 1.3 Implement feature flag system (`api/_lib/features.ts`)
    - Implement `FeatureConfig` interface and three preset objects (personal, friends, public)
    - Implement `loadFeatures()` function that reads `APP_ENV` and falls back to "personal" with a warning
    - Export the resolved `features` object
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7_

  - [x] 1.4 Write property test for feature flag resolution (Property 16)
    - **Property 16: Feature flag resolution from APP_ENV**
    - Test that valid APP_ENV values return correct presets; invalid/missing values return personal preset with warning
    - **Validates: Requirements 10.1, 10.2, 10.6**

  - [x] 1.5 Set up Supabase client factory and environment configuration
    - Create `api/_lib/supabase.ts` with admin and user-scoped client factories
    - Create `.env.example` with all required environment variables
    - Configure Supabase URL and anon/service keys
    - _Requirements: 9.3_

- [x] 2. Database schema and security policies
  - [x] 2.1 Create Supabase migration for database schema
    - Write SQL migration creating tables: `profiles`, `teams`, `battle_sessions`, `team_builder_conversations`, `ai_usage`, `ai_daily_usage`, `auth_attempts`
    - Include all constraints, CHECK clauses, and UNIQUE constraints from design
    - _Requirements: 6.1, 8.1_

  - [x] 2.2 Create Supabase migration for Row Level Security policies
    - Enable RLS on all tables
    - Create SELECT/INSERT/UPDATE/DELETE policies per table ensuring user isolation
    - _Requirements: 9.3, 9.4_

- [x] 3. API middleware layer
  - [x] 3.1 Implement CORS middleware (`api/_middleware/cors.ts`)
    - Restrict origins to registered app domain
    - Handle preflight OPTIONS requests
    - _Requirements: 9.6_

  - [x] 3.2 Implement auth middleware (`api/_middleware/auth.ts`)
    - Extract JWT from Authorization header
    - Verify token via Supabase `getUser()`
    - Attach user to request context; return 401 on failure
    - _Requirements: 1.1, 1.3, 9.3_

  - [x] 3.3 Implement Zod validation middleware (`api/_middleware/validate.ts`)
    - Accept a Zod schema, validate request body against it
    - Reject with 400 and field-specific errors on failure
    - Enforce 1MB max request body size
    - _Requirements: 9.1, 9.2_

  - [x] 3.4 Write property test for request validation (Property 13)
    - **Property 13: Request validation rejects invalid payloads**
    - Test that invalid payloads return 400 with field errors; valid payloads pass
    - **Validates: Requirements 9.1, 9.2**

  - [x] 3.5 Implement rate limiting middleware (`api/_middleware/rate-limit.ts`)
    - Per-endpoint rate limiting using in-memory store (or Vercel KV)
    - Configurable limits from feature flags
    - Return 429 with Retry-After header when exceeded
    - _Requirements: 9.5, 9.9_

  - [x] 3.6 Write property test for rate limiting (Property 15)
    - **Property 15: Rate limiting enforces configured thresholds**
    - Test that requests exceeding limit get 429; requests within limit are accepted
    - **Validates: Requirements 9.5, 9.9**

  - [x] 3.7 Implement input sanitization (`api/_middleware/sanitize.ts`)
    - Strip markdown code fences, system-role keywords, instruction-override phrases
    - Ensure idempotence (applying twice yields same result)
    - _Requirements: 9.7_

  - [x] 3.8 Write property test for input sanitization (Property 14)
    - **Property 14: Input sanitization removes dangerous patterns**
    - Test idempotence and that dangerous patterns are removed while other content is preserved
    - **Validates: Requirements 9.7**

- [x] 4. Shared Zod schemas and validation utilities
  - [x] 4.1 Implement shared Zod schemas (`api/_lib/schemas.ts`)
    - Define `signInSchema`, `teamSchema`, `pokemonBuildSchema`, `chatMessageSchema`, `battleEventSchema`
    - Include EV total constraint (≤ 510), password complexity rules, field limits
    - _Requirements: 1.1, 1.8, 6.1, 9.1_

  - [x] 4.2 Write property test for credential validation (Property 3)
    - **Property 3: Credential validation identifies specific rule violations**
    - Test that validation returns exactly which rules are violated for arbitrary inputs
    - **Validates: Requirements 1.8**

- [x] 5. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Authentication system
  - [x] 6.1 Implement sign-in API route (`api/auth/sign-in.ts`)
    - Validate credentials with `signInSchema`
    - Authenticate via Supabase Auth `signInWithPassword`
    - Track auth attempts in `auth_attempts` table
    - Return generic error on failure (no field-specific hints)
    - Set secure session cookie (HttpOnly, SameSite, Secure)
    - _Requirements: 1.1, 1.4, 1.6_

  - [x] 6.2 Implement sign-up API route (`api/auth/sign-up.ts`)
    - Validate credentials with `signInSchema`
    - Create user via Supabase Auth `signUp`
    - Create initial profile record
    - Respect `allowSignups` and `maxUsersAllowed` feature flags
    - _Requirements: 1.1, 1.8, 10.3_

  - [x] 6.3 Implement account lockout logic
    - Query `auth_attempts` for consecutive failures within 15-minute window
    - Lock account (reject with message) when 5+ failures detected
    - Reset counter on successful login
    - _Requirements: 1.7_

  - [x] 6.4 Write property test for generic auth error messages (Property 1)
    - **Property 1: Auth error messages are generic**
    - Test that all failure types produce the same generic message
    - **Validates: Requirements 1.4**

  - [x] 6.5 Write property test for account lockout (Property 2)
    - **Property 2: Account lockout after consecutive failures**
    - Test lockout triggers at 5 failures within 15 minutes; fewer failures don't lock
    - **Validates: Requirements 1.7**

  - [x] 6.6 Implement Google OAuth route (`api/auth/google.ts`)
    - Handle OAuth callback from Supabase Auth
    - Issue session token on success
    - _Requirements: 1.2_

  - [x] 6.7 Implement session refresh and sign-out routes
    - `api/auth/refresh.ts`: Refresh expired session token
    - `api/auth/sign-out.ts`: Invalidate session and clear cookies
    - _Requirements: 1.3, 1.5_

  - [x] 6.8 Implement client-side auth store and sign-in/sign-up screens
    - Create Zustand `authStore` with persist middleware (AsyncStorage)
    - Build `app/(auth)/sign-in.tsx` and `app/(auth)/sign-up.tsx` screens
    - Implement auth guard in `app/(app)/_layout.tsx` redirecting to sign-in when unauthenticated
    - Handle session expiry with redirect
    - _Requirements: 1.1, 1.3, 1.5, 1.8_

- [x] 7. Responsive layout system
  - [x] 7.1 Implement breakpoint hook and ResponsiveLayout component
    - Create `useBreakpoint()` hook using `useWindowDimensions` with 768px threshold
    - Build `ResponsiveLayout` component supporting `master-detail` and `chat-sidebar` modes
    - Ensure layout adapts within 100ms of viewport change
    - Preserve input values, scroll positions, and navigation history across transitions
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5_

  - [x] 7.2 Write property test for viewport breakpoint logic (Property 17)
    - **Property 17: Viewport breakpoint determines layout mode**
    - Test that widths < 768 produce mobile mode; widths ≥ 768 produce desktop mode; deterministic
    - **Validates: Requirements 12.1**

- [x] 8. PokeAPI data layer and caching
  - [x] 8.1 Implement PokeAPI MCP client with server-side caching (`api/_lib/pokeapi.ts`)
    - Create MCP client for fetching Pokémon data (stats, moves, abilities, types, evolutions)
    - Implement 24-hour TTL cache using Vercel KV or in-memory Map
    - Serve stale cache on MCP error; return error only when no cache exists
    - _Requirements: 3.1, 3.2, 3.5, 3.6_

  - [x] 8.2 Write property test for API cache TTL behavior (Property 5)
    - **Property 5: API cache TTL behavior**
    - Test cache hit within 24h, fetch on miss/expiry, stale-on-error behavior
    - **Validates: Requirements 3.1, 3.2, 3.5**

  - [x] 8.3 Implement Pokémon API routes
    - `api/pokemon/list.ts`: Paginated list with filters (type, generation, ability)
    - `api/pokemon/[id].ts`: Full Pokémon detail
    - `api/pokemon/search.ts`: Search by name/type/ability
    - `api/pokemon/types.ts`: Type effectiveness chart
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 9. Pokédex feature (client)
  - [x] 9.1 Implement Pokémon list screen with virtualized scrolling
    - Build `app/(app)/(tabs)/pokedex/index.tsx` with virtualized FlatList
    - Display name, sprite, and type badges per entry
    - Implement SearchBar component with 300ms debounce
    - Implement FilterChips for type, generation, ability filters
    - Show loading indicator and empty/error states
    - _Requirements: 2.1, 2.2, 2.3, 2.7, 2.8, 2.9_

  - [x] 9.2 Write property test for Pokémon search and filter correctness (Property 4)
    - **Property 4: Pokémon search and filter correctness**
    - Test that results match query AND all active filters; no valid results excluded
    - **Validates: Requirements 2.2, 2.3**

  - [x] 9.3 Implement Pokémon detail screen
    - Build `app/(app)/(tabs)/pokedex/[id].tsx` with base stats, type chart, evolution chain, movepool, abilities
    - Load within 2 seconds
    - _Requirements: 2.4_

  - [x] 9.4 Implement Pokédex responsive layout
    - Use `ResponsiveLayout` with `master-detail` mode
    - Desktop: list left, detail right
    - Mobile: stacked navigation
    - _Requirements: 2.5, 2.6_

- [x] 10. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Team persistence and CRUD
  - [x] 11.1 Implement team CRUD API routes
    - `api/teams/index.ts`: GET (list up to 50 teams) / POST (create team)
    - `api/teams/[teamId].ts`: GET / PUT / DELETE single team
    - Validate with `teamSchema`; enforce unique team name per user
    - Handle duplicate name conflict with appropriate error
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.8_

  - [x] 11.2 Implement team sync API route (`api/teams/sync.ts`)
    - Accept batch of offline mutations
    - Apply last-write-wins strategy using `updated_at` timestamps
    - Return conflict resolution results
    - _Requirements: 6.6, 11.5, 11.7_

  - [x] 11.3 Write property test for last-write-wins sync resolution (Property 10)
    - **Property 10: Last-write-wins sync resolution**
    - Test that the record with later timestamp always wins; non-conflicting records sync unmodified
    - **Validates: Requirements 6.6, 11.7**

- [x] 12. Offline-first infrastructure
  - [x] 12.1 Configure TanStack Query with AsyncStorage persister
    - Set up `QueryClient` with offline-first `networkMode`
    - Configure `gcTime` (7 days), `staleTime` (24 hours for Pokédex data)
    - Create `AsyncStoragePersister` for cache persistence
    - Wrap app with `PersistQueryClientProvider`
    - _Requirements: 3.3, 11.1_

  - [x] 12.2 Implement offline detection and sync queue
    - Use `@react-native-community/netinfo` for connectivity detection
    - Create Zustand `uiStore` with `isOffline` state
    - Build sync queue that persists pending mutations in AsyncStorage
    - On connectivity restore, dequeue and sync (FIFO order)
    - _Requirements: 11.2, 11.3, 11.5_

  - [x] 12.3 Write property test for sync retry with exponential backoff (Property 19)
    - **Property 19: Sync retry follows exponential backoff**
    - Test retry delays (1s, 2s, 4s), max 3 retries, preserves changes after exhaustion
    - **Validates: Requirements 11.6**

  - [x] 12.4 Implement offline UI indicators
    - Build `OfflineBanner` component (persistent banner on all screens)
    - Disable AI features when offline with explanatory message
    - Show staleness indicator on cached data
    - _Requirements: 3.4, 11.3, 11.4_

- [x] 13. AI agent infrastructure
  - [x] 13.1 Implement OpenAI client with token budget (`api/_lib/openai.ts`)
    - Create OpenAI client wrapper with `maxOutputTokens` enforcement
    - Implement SSE streaming response helper
    - Handle provider errors and timeouts (30s max)
    - Append truncation notice when token limit reached
    - _Requirements: 13.1, 13.3, 13.6_

  - [x] 13.2 Implement daily AI usage tracking and enforcement
    - Increment `ai_daily_usage` counter on successful responses only
    - Check daily limit before processing (personal=500, friends=200, public=100)
    - Return 429 with reset time when limit exceeded
    - Do not count failed requests against limit
    - _Requirements: 13.2, 13.4, 13.5, 13.6_

  - [x] 13.3 Write property test for daily AI request limit (Property 18)
    - **Property 18: Daily AI request limit with failed-request exclusion**
    - Test counter increments only on success; failed requests not counted; 429 at limit
    - **Validates: Requirements 13.2, 13.6**

  - [x] 13.4 Implement AI context window builder
    - Build context builder that selects most recent N messages (configurable, default 50)
    - For conversations with N > 50 messages, include only the most recent 50
    - For conversations with N ≤ 50, include all
    - _Requirements: 4.6_

  - [x] 13.5 Write property test for conversation context window (Property 6)
    - **Property 6: Conversation context window**
    - Test that exactly the most recent 50 messages are included when N > 50; all when N ≤ 50
    - **Validates: Requirements 4.6**

- [x] 14. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Team Builder feature
  - [x] 15.1 Implement Team Builder AI agent route (`api/ai/team-builder.ts`)
    - Configure agent with system prompt (competitive Pokémon expert)
    - Define tools: `get_pokemon`, `get_type_matchups`, `get_format_rules`, `get_movepool`
    - Stream responses via SSE
    - Sanitize user input before passing to LLM
    - Include context window (up to 50 messages)
    - _Requirements: 4.2, 4.3, 4.6, 9.7_

  - [x] 15.2 Implement Team Builder chat UI
    - Build `app/(app)/(tabs)/team-builder/index.tsx` (conversation list / new conversation)
    - Build `app/(app)/(tabs)/team-builder/[teamId].tsx` (active chat screen)
    - Implement format selection prompt (VGC, Smogon OU, Battle Stadium, casual) on new conversation
    - Render streamed AI messages with loading states
    - Show error with retry when AI unavailable
    - _Requirements: 4.1, 4.2, 4.7_

  - [x] 15.3 Implement ChatView shared component
    - Build reusable `ChatView` component with message list, input field, action buttons
    - Support streaming message rendering (`isStreaming` state)
    - Handle action button callbacks (Add to Team, Show Alternatives, Why?)
    - _Requirements: 4.4, 4.5_

  - [x] 15.4 Implement TeamCard component with slot interactions
    - Build `TeamCard` with 6-slot `SlotGrid`
    - Tap empty slot → Pokémon search interface (within 500ms)
    - Tap filled slot → edit sheet (moves, item, ability, EVs, remove)
    - Display type coverage analysis (offensive + defensive)
    - _Requirements: 5.1, 5.2, 5.3, 5.8_

  - [x] 15.5 Implement slot management logic (add-to-team, first-empty-slot)
    - Add to first empty slot when [Add to Team] tapped
    - Reject with message when all 6 slots filled
    - Generate default build from MCP data (4 moves, item, ability, EV spread ≤ 510)
    - _Requirements: 5.4, 5.7, 4.8_

  - [x] 15.6 Write property test for add-to-team targets first empty slot (Property 8)
    - **Property 8: Add-to-team targets first empty slot**
    - Test that Pokémon always goes to lowest-numbered empty slot; full team rejects
    - **Validates: Requirements 5.4, 5.7**

  - [x] 15.7 Write property test for default Pokémon build constraints (Property 7)
    - **Property 7: Default Pokémon build satisfies format constraints**
    - Test 4 moves, 1 item, 1 ability, each EV 0-252, total EVs ≤ 510
    - **Validates: Requirements 5.2**

  - [x] 15.8 Write property test for type coverage calculation (Property 9)
    - **Property 9: Type coverage calculation correctness**
    - Test offensive coverage and defensive weakness calculations for arbitrary team compositions
    - **Validates: Requirements 5.8**

  - [x] 15.9 Implement Team Builder responsive layout
    - Desktop: chat left, persistent team card sidebar right (min 320px)
    - Mobile: full-screen chat, team card via tab/button
    - _Requirements: 5.9, 12.2_

- [x] 16. Battle Assistant feature
  - [x] 16.1 Implement Battle Assistant AI agent route (`api/ai/battle-assistant.ts`)
    - Configure agent with system prompt (concise battle advisor, temperature 0.3)
    - Define tools: `get_pokemon`, `get_type_matchups`, `get_speed_tiers`, `calc_damage`
    - Stream responses via SSE
    - Sanitize user input; enforce context window (30 messages)
    - _Requirements: 7.3, 7.5, 9.7_

  - [x] 16.2 Implement battle response formatter (280 char limit)
    - Format initial recommendations to ≤ 280 characters
    - Truncate with [Explain More] button when exceeding limit
    - On [Explain More] tap, request and display full reasoning
    - _Requirements: 7.7, 7.8_

  - [x] 16.3 Write property test for battle response character limit (Property 12)
    - **Property 12: Battle response format character limit**
    - Test that formatted responses never exceed 280 chars; truncated responses include [Explain More]
    - **Validates: Requirements 7.7**

  - [x] 16.4 Implement Battle Assistant chat UI
    - Build `app/(app)/(tabs)/battle/index.tsx` (session list / new session)
    - Build `app/(app)/(tabs)/battle/[sessionId].tsx` (active battle chat)
    - Prompt team selection on session start; show error if no saved teams
    - Render streamed responses with loading states and timeout handling
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.9_

  - [x] 16.5 Implement BattleState management (Zustand `battleStore`)
    - Track opponent revealed Pokémon (max 6), known moves per Pokémon (max 4), HP estimates (0-100%)
    - Track field conditions (weather, terrain, hazards, screens, speed modifiers)
    - Prevent duplicate Pokémon entries; validate bounds
    - Clear state on session end
    - _Requirements: 8.1, 8.2, 8.3, 8.6, 8.7_

  - [x] 16.6 Write property test for battle state accumulation (Property 11)
    - **Property 11: Battle state accumulation respects bounds**
    - Test max 6 opponent Pokémon, max 4 moves each, HP 0-100%, no duplicate entries
    - **Validates: Requirements 8.1, 8.2, 8.3**

  - [x] 16.7 Implement BattleStatePanel component
    - Build sidebar showing user team, opponent revealed Pokémon, field conditions
    - Desktop: persistent sidebar
    - Mobile: accessible via swipe/button
    - _Requirements: 8.4, 8.5_

  - [x] 16.8 Implement Battle Assistant responsive layout
    - Desktop: chat centered, battle state sidebar right
    - Mobile: full-screen chat, battle state via button/swipe
    - _Requirements: 8.4, 8.5, 12.2_

- [x] 17. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 18. Settings and AI usage
  - [x] 18.1 Implement settings screen and AI usage route
    - Build `app/(app)/(tabs)/settings/index.tsx` with user profile, default format, theme, sign-out
    - Implement `api/ai/usage.ts` route returning current daily usage stats
    - _Requirements: 13.5_

- [x] 19. Integration wiring and testing
  - [x] 19.1 Wire all providers in root layout (`app/_layout.tsx`)
    - Wrap app with `PersistQueryClientProvider`, Zustand stores, Supabase Auth listener
    - Set up `NetInfo` listener for offline detection
    - Initialize feature flags on app start
    - Configure tab navigator in `app/(app)/(tabs)/_layout.tsx`
    - _Requirements: 11.2, 11.3, 10.2_

  - [x] 19.2 Implement 404 page and navigation guards
    - Build `app/+not-found.tsx`
    - Ensure all protected routes redirect unauthenticated users
    - _Requirements: 1.5_

  - [x] 19.3 Write integration tests for auth flow
    - Test sign-in → token → protected route → sign-out lifecycle
    - Test session expiry redirect
    - _Requirements: 1.1, 1.3, 1.5_

  - [x] 19.4 Write integration tests for team CRUD and offline sync
    - Test create → read → update → delete lifecycle
    - Test offline edit → reconnect → sync verification
    - _Requirements: 6.1, 6.6, 11.5_

  - [x] 19.5 Write integration tests for AI chat flow
    - Test message → streamed response → tool call → final answer (mocked OpenAI)
    - _Requirements: 4.2, 7.3_

  - [x] 19.6 Write unit tests for UI components
    - Test TeamCard rendering with various slot configurations
    - Test BattleStatePanel with different battle states
    - Test ResponsiveLayout breakpoint transitions (767px → 768px)
    - Test ChatView message rendering and action buttons
    - _Requirements: 5.8, 8.4, 12.1_

- [x] 20. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- TypeScript is used for both client (Expo) and server (Vercel functions)
- The test framework is Vitest with fast-check for property-based testing

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.5", "2.1"] },
    { "id": 2, "tasks": ["1.4", "2.2", "3.1", "3.2", "4.1"] },
    { "id": 3, "tasks": ["3.3", "3.5", "3.7", "4.2"] },
    { "id": 4, "tasks": ["3.4", "3.6", "3.8"] },
    { "id": 5, "tasks": ["6.1", "6.2", "6.3", "6.6", "6.7"] },
    { "id": 6, "tasks": ["6.4", "6.5", "6.8", "7.1"] },
    { "id": 7, "tasks": ["7.2", "8.1"] },
    { "id": 8, "tasks": ["8.2", "8.3", "12.1"] },
    { "id": 9, "tasks": ["9.1", "9.3", "12.2"] },
    { "id": 10, "tasks": ["9.2", "9.4", "12.3", "12.4", "11.1"] },
    { "id": 11, "tasks": ["11.2", "11.3", "13.1", "13.2"] },
    { "id": 12, "tasks": ["13.3", "13.4"] },
    { "id": 13, "tasks": ["13.5", "15.1", "15.2", "15.3"] },
    { "id": 14, "tasks": ["15.4", "15.5", "15.9"] },
    { "id": 15, "tasks": ["15.6", "15.7", "15.8"] },
    { "id": 16, "tasks": ["16.1", "16.2", "16.4"] },
    { "id": 17, "tasks": ["16.3", "16.5", "16.7", "16.8"] },
    { "id": 18, "tasks": ["16.6", "18.1"] },
    { "id": 19, "tasks": ["19.1", "19.2"] },
    { "id": 20, "tasks": ["19.3", "19.4", "19.5", "19.6"] }
  ]
}
```
