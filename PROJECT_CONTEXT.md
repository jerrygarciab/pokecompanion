# PokéCompanion — Project Context

## Overview

PokéCompanion is a cross-platform companion app for Pokémon trainers. It helps with game exploration (Pokédex), competitive team preparation (Team Builder), and real-time battle strategy (Battle Assistant). The app is AI-agent powered, conversational-first, and designed for personal use with growth-ready architecture.

---

## Target Platforms

- **Mobile:** iOS + Android via PWA (Add to Home Screen, no app store submission)
- **Web:** Full desktop experience with responsive multi-panel layouts
- **Approach:** Mobile-first design, but web must be 100% user-friendly with proper desktop layouts

---

## Core Features

### 1. Pokédex

- Browse/search all Pokémon with filters (type, generation, ability)
- Detailed view: stats, type chart, evolution chain, movepool, abilities
- Data sourced from PokeAPI (via MCP server)
- **Web layout:** Master-detail (list on left, detail on right)
- **Mobile layout:** Stacked list → detail navigation

### 2. Team Builder (AI-Powered, Conversational)

- Chat-based interface — user talks to an AI agent to build teams
- Agent asks which competitive format before building (VGC, Smogon OU, Battle Stadium, casual)
- Agent renders interactive team cards inline in the conversation
- Team cards show 6 slots with Pokémon, moves, items, abilities, EVs
- **Interactions (no drag-and-drop):**
  - Tap-to-select slot system (tap empty slot → search → pick)
  - Inline action buttons from agent messages ([Add to Team], [Show Alternatives], [Why?])
  - Tap filled slot → edit sheet (change moves, item, ability, EVs) or remove
- Type coverage analysis visible alongside team
- Save/load multiple teams per user
- **Web layout:** Chat on left, live team card summary on right
- **Mobile layout:** Full-screen chat, team card accessible via tab/button
- **v2 evolution:** Visual grid + chat sidebar hybrid

### 3. Battle Assistant (AI-Powered, Conversational)

- Fully conversational chat interface, real-time from phone
- User selects their saved team before starting a battle session
- User inputs battle events naturally: "They sent out Toxapex, I have Garchomp out"
- Agent recommends: optimal move, switch suggestions, predictions
- Agent maintains battle state context across conversation (revealed Pokémon, known moves, HP estimates)
- Agent has PokeAPI MCP access for type matchups, move data, speed tiers
- Responses optimized for speed: short, actionable, with optional "explain more"
- **Web layout:** Chat centered, persistent battle state sidebar (your team, opponent's revealed, field conditions)
- **Mobile layout:** Full-screen chat, battle state accessible via swipe/button

---

## Technical Architecture

### Frontend

- **Framework:** React Native with Expo (SDK 51+)
- **Routing:** Expo Router (file-based, works on mobile + web)
- **Web support:** Expo Web (first-class, built-in)
- **PWA:** Configured for Add to Home Screen, offline support, push notifications
- **State management:** Zustand or Redux Toolkit
- **Responsive design:** `useWindowDimensions` + custom breakpoint hooks for mobile/tablet/desktop layouts

### Backend

- **Hosting:** Vercel Serverless Functions
- **Runtime:** Node.js
- **Responsibilities:**
  - Proxy/cache PokeAPI data (avoid rate limits, add speed)
  - Host AI agent logic (prompt routing, context management)
  - Manage user data CRUD
  - Auth session validation

### Database & Auth

- **Provider:** Supabase (free tier)
- **Auth:** Supabase Auth (email + Google sign-in)
- **Database:** Supabase Postgres
- **Security:** Row Level Security (RLS) on all tables
- **Storage:** Supabase file storage if needed (team exports, etc.)

### AI / LLM

- **Provider:** OpenAI (GPT-4o-mini)
- **Usage:** Two agents — Team Builder agent + Battle Assistant agent
- **Data access:** Both agents have PokeAPI MCP tool access for real-time Pokémon data
- **Context management:** Each conversation scoped to authenticated user's data

### Data Source

- **PokeAPI** via MCP server
- Pokémon stats, types, moves, abilities, matchups, evolution chains
- Cached at backend layer for performance

### API Configuration

- **Base URL module:** `lib/apiConfig.ts` — single source of truth for the backend API URL
- All client-side code imports `API_BASE` from this module (never reads `EXPO_PUBLIC_API_URL` directly or hardcodes paths)
- Resolves to `EXPO_PUBLIC_API_URL` env var at build time (e.g., `http://localhost:3000` in dev)
- Fetch calls use `${API_BASE}/api/...` pattern consistently across all screens and stores

### Offline Support

- Local-first approach using TanStack Query with persistence (or WatermelonDB)
- Teams and Pokédex data cached locally
- Syncs when online
- Battle assistant requires connectivity (LLM API calls)

---

## Code Quality & Linting

### ESLint (Flat Config)

- **Config file:** `eslint.config.mjs` (ESLint v9 flat config format)
- **Parser:** typescript-eslint with type-aware linting (`projectService: true`)
- **Layers (ordered):**
  1. **Global ignores:** `node_modules/`, `.expo/`, `dist/`, `assets/`, `*.generated.ts`
  2. **Base TypeScript:** All `.ts/.tsx` files — `recommendedTypeChecked`, import ordering, consistent type imports, no-explicit-any (warn)
  3. **App code (React/RN):** `app/`, `components/`, `hooks/`, `lib/`, `stores/`, `contexts/`, `types/` — React plugin, hooks rules, jsx-no-leaked-render
  4. **API code (Vercel):** `api/` — Node.js globals, no-console (warn)
  5. **Test code:** `__tests__/` — Vitest globals, relaxed type rules (no-explicit-any off, no-non-null-assertion off)
  6. **Prettier (last):** `eslint-config-prettier` disables all formatting rules to avoid conflicts

### Prettier

- **Config file:** `.prettierrc`
- **Settings:** `semi: true`, `singleQuote: true`, `trailingComma: "all"`, `tabWidth: 2`, `printWidth: 100`
- **Ignore file:** `.prettierignore` — excludes `node_modules/`, `.expo/`, `dist/`, `assets/`, `*.generated.ts`, `package-lock.json`

### Scripts

| Script          | Command                                      | Purpose                    |
| --------------- | -------------------------------------------- | -------------------------- |
| `lint`          | `eslint .`                                   | Check for lint issues      |
| `lint:fix`      | `eslint . --fix`                             | Auto-fix lint issues       |
| `format`        | `prettier --write "**/*.{ts,tsx,json,md}"`   | Format all files           |
| `format:check`  | `prettier --check "**/*.{ts,tsx,json,md}"`   | Check formatting (CI)      |

---

## User & Account Model

### Auth Flow

1. Open app → Sign in screen
2. Sign in with email/password or Google (Supabase Auth)
3. Session token stored locally, stays logged in
4. All data tied to user ID, enforced by RLS

### Data Model (Core)

```
User
├── Teams[] (name, format, 6 pokémon with moves/items/abilities/EVs)
├── Battle Sessions[] (conversation history, battle state snapshots)
└── Preferences (default format, theme, etc.)
```

### Growth Model

- Currently: single user (you)
- Ready for: multi-user via feature flag configuration
- No invite system needed now, but schema supports it

---

## Security

### Implemented Now

- Supabase Auth with JWT tokens
- Row Level Security (RLS) on all database tables
- Input validation on every API request (Zod schemas)
- Rate limiting on AI endpoints (global)
- CORS locked to app domain (via `corsMiddleware` applied to every API route handler)
- HTTPS everywhere (Vercel default)
- Prompt injection mitigation (sandboxed user input to agents)
- Token budget per AI request (prevents runaway costs)
- Secure session cookies (HttpOnly, SameSite, Secure)

### Wired but Dormant (Feature Flagged)

- Per-user rate limiting
- Email verification requirement
- 2FA (TOTP) — middleware stub + schema ready
- Abuse detection — middleware hook, no logic yet
- Audit logging — log wrapper, writes to console in dev, DB when enabled
- Team sharing — DB schema includes sharing fields, UI hidden
- Invite system — API route exists, returns 403 when disabled

---

## Growth-Ready Feature Flags

```typescript
// config/features.ts
const env = process.env.APP_ENV || 'personal'; // 'personal' | 'friends' | 'public'

const presets = {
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
  friends: {
    allowSignups: true,
    maxUsersAllowed: 25,
    requireEmailVerification: true,
    enable2FA: false,
    enableRateLimitPerUser: true,
    enableAbuseDetection: false,
    enableAuditLog: false,
    enableTeamSharing: true,
    enableBattleHistory: true,
    enableOfflineMode: true,
    aiRequestsPerMinute: 10,
    aiRequestsPerDay: 200,
  },
  public: {
    allowSignups: true,
    maxUsersAllowed: Infinity,
    requireEmailVerification: true,
    enable2FA: true,
    enableRateLimitPerUser: true,
    enableAbuseDetection: true,
    enableAuditLog: true,
    enableTeamSharing: true,
    enableBattleHistory: true,
    enableOfflineMode: true,
    aiRequestsPerMinute: 5,
    aiRequestsPerDay: 100,
  },
};

export const features = presets[env];
```

One environment variable change adapts the entire security + feature posture.

---

## Hosting & Infrastructure

| Service     | Provider         | Tier          | Purpose                 |
| ----------- | ---------------- | ------------- | ----------------------- |
| Frontend    | Vercel           | Free          | Static site + SSR       |
| Backend API | Vercel Functions | Free          | Serverless API routes   |
| Database    | Supabase         | Free          | Postgres + Auth + RLS   |
| AI API      | OpenAI           | Pay-as-you-go | GPT-4o-mini (~$1-5/mo)  |
| Domain      | TBD              | Later         | Custom domain after MVP |

**Estimated monthly cost:** $0-5 (only AI API calls)

---

## UX Principles

- **Conversational-first:** Both major features (team builder, battle assistant) are chat-based
- **Mobile-primary:** Designed for use at tournaments, on the couch, on the go
- **Web-polished:** Multi-panel responsive layouts for desktop (not just a stretched mobile view)
- **No drag-and-drop:** Tap-to-select + inline action buttons for cross-platform consistency
- **Speed matters:** Battle assistant responses must be fast and concise
- **Offline capable:** Core data (teams, Pokédex) available without connectivity

---

## Project Maintenance

- This `PROJECT_CONTEXT.md` file is the single source of truth for project decisions
- Updated as the project evolves
- Designed to be portable between IDEs and LLMs — any AI can read this and have full context
- Complements the `.kiro/specs/` structured spec files

---

## Spec Session Prompt

Use this to kick off the Spec session:

> Build PokéCompanion — a unified Expo (iOS/Android/Web PWA) app for Pokémon trainers with three core features: (1) Pokédex powered by PokeAPI MCP, (2) Conversational AI team builder with inline team cards and tap-to-select interactions, (3) Conversational AI battle assistant for real-time strategy. Tech stack: Expo + Expo Router, Vercel (hosting + functions), Supabase (auth + DB, free tier), OpenAI GPT-4o-mini. Growth-ready architecture with feature flags (personal/friends/public presets). Security: RLS, JWT, Zod validation, rate limiting, with 2FA/audit/abuse detection wired but dormant. Offline-first with local caching. See PROJECT_CONTEXT.md for full architectural decisions.
