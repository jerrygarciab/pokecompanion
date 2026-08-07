# PokéCompanion

A cross-platform companion app for competitive Pokémon trainers. Built with Expo (React Native) for iOS, Android, and Web, with a Vercel serverless API backend and Supabase for data persistence.

## Features

- **Pokédex** — Browse, search, and filter 1025 Pokémon with stats, type charts, evolution chains, and movepools
- **Team Builder** — AI-powered team building with format-specific advice (VGC, Smogon OU, Battle Stadium, Casual)
- **Battle Assistant** — Real-time AI strategy advisor with battle state tracking
- **Offline-First** — Works offline with sync queue and stale data indicators
- **Responsive** — Adapts from phone to desktop with master-detail layouts at 768px breakpoint

## Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** 9+ (comes with Node)
- **Expo CLI** — installed globally or via npx
- **Supabase** project (free tier works)
- **OpenAI API key** (for AI features)
- **Vercel** account (for API deployment, optional for local dev)

## Getting Started

### 1. Clone and install dependencies

```bash
cd pokeapp-companio
npm install
```

### 2. Set up environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

Required variables:

| Variable                    | Description                                                  |
| --------------------------- | ------------------------------------------------------------ |
| `SUPABASE_URL`              | Your Supabase project URL (e.g., `https://xyz.supabase.co`)  |
| `SUPABASE_ANON_KEY`         | Supabase anon/public key                                     |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only)                 |
| `OPENAI_API_KEY`            | OpenAI API key for AI features                               |
| `APP_ENV`                   | Deployment preset: `personal`, `friends`, or `public`        |
| `ALLOWED_ORIGIN`            | CORS origin for API requests (e.g., `http://localhost:8081`) |

### 3. Set up the database

Run the Supabase migrations to create tables and RLS policies:

```bash
# If using Supabase CLI:
supabase db push

# Or manually run the SQL files in your Supabase dashboard:
# supabase/migrations/001_initial_schema.sql
# supabase/migrations/002_rls_policies.sql
```

The migrations create these tables: `profiles`, `teams`, `battle_sessions`, `team_builder_conversations`, `ai_usage`, `ai_daily_usage`, `auth_attempts`.

### 4. Enable Google OAuth (optional)

In your Supabase dashboard:

1. Go to **Authentication → Providers → Google**
2. Add your Google OAuth client ID and secret
3. Set the redirect URL to your app's callback

## Running the App

### Development (all platforms)

```bash
npm start
```

This launches the Expo dev server. Then:

- Press `w` for web
- Press `i` for iOS simulator
- Press `a` for Android emulator
- Scan the QR code with Expo Go on a physical device

### Platform-specific

```bash
npm run web       # Web only
npm run ios       # iOS simulator
npm run android   # Android emulator
```

### API (local development)

The API is designed for Vercel serverless functions. For local development, use the Vercel CLI:

```bash
# Install Vercel CLI if you haven't
npm i -g vercel

# Run the API locally
vercel dev
```

This serves the `api/` directory as serverless functions on `http://localhost:3000`. Set `ALLOWED_ORIGIN=http://localhost:8081` in your `.env` to allow the Expo dev server to call the API.

Alternatively, you can point the client directly at a deployed Vercel project by setting `EXPO_PUBLIC_API_URL` in your environment.

## Running Tests

```bash
# Run the full test suite (479 tests)
npm test

# Run tests in watch mode
npm run test:watch

# Run a specific test file
npx vitest run __tests__/api/_lib/features.test.ts

# Run property-based tests only
npx vitest run --grep "Property"
```

The test suite includes:

- **Unit tests** for API routes, middleware, stores, components, and utilities
- **Property-based tests** (fast-check) validating 19 formal correctness properties
- **Integration tests** for auth flow, team CRUD + offline sync, and AI chat

## Project Structure

```
pokeapp-companio/
├── api/                    # Vercel serverless functions (backend)
│   ├── auth/               # Sign-in, sign-up, OAuth, refresh, sign-out
│   ├── pokemon/            # Pokédex data routes (list, detail, search, types)
│   ├── teams/              # Team CRUD + offline sync
│   ├── ai/                 # AI agent routes (team-builder, battle-assistant, usage)
│   ├── _middleware/        # Shared middleware (CORS, auth, validation, rate-limit, sanitize)
│   └── _lib/              # Shared utilities (supabase, openai, pokeapi, schemas, features)
├── app/                    # Expo Router file-based routing (frontend)
│   ├── (auth)/             # Sign-in and sign-up screens
│   ├── (app)/              # Authenticated app shell
│   │   └── (tabs)/        # Tab navigator
│   │       ├── pokedex/   # Pokédex list + detail
│   │       ├── team-builder/ # Team builder chat
│   │       ├── battle/    # Battle assistant chat
│   │       └── settings/  # User settings
│   ├── _layout.tsx        # Root layout with providers
│   └── +not-found.tsx     # 404 page
├── components/             # Shared React Native components
├── contexts/               # React contexts (PokedexContext)
├── hooks/                  # Custom hooks (useBreakpoint)
├── lib/                    # Client-side utilities (queryClient, syncManager, filters, etc.)
├── stores/                 # Zustand stores (auth, ui, battle)
├── types/                  # TypeScript type definitions
├── supabase/migrations/    # Database schema and RLS policies
├── __tests__/              # Test files (mirrors source structure)
└── vercel.json             # Vercel deployment configuration
```

## APP_ENV Presets

The `APP_ENV` variable controls feature flags:

| Feature            | `personal` | `friends` | `public` |
| ------------------ | ---------- | --------- | -------- |
| Max users          | 1          | 20        | 10,000   |
| Email verification | No         | Yes       | Yes      |
| 2FA                | No         | No        | Yes      |
| Rate limiting      | No         | Yes       | Yes      |
| AI requests/day    | 500        | 200       | 100      |
| AI requests/min    | 20         | 10        | 5        |
| Team sharing       | No         | Yes       | Yes      |
| Abuse detection    | No         | No        | Yes      |

## Deploying

### Frontend (Expo)

```bash
# Build for web (static export)
npx expo export --platform web

# Build native apps with EAS
eas build --platform ios
eas build --platform android
```

### Backend (Vercel)

```bash
# Deploy to Vercel
vercel

# Or link to a Git repo for automatic deploys
vercel link
```

Set all environment variables in your Vercel project settings (Dashboard → Settings → Environment Variables).

## Tech Stack

| Layer      | Technology                                         |
| ---------- | -------------------------------------------------- |
| Frontend   | Expo (React Native), Expo Router, TypeScript       |
| State      | Zustand (persist via AsyncStorage), TanStack Query |
| Backend    | Vercel Serverless Functions (Node.js)              |
| Database   | Supabase (PostgreSQL + Auth + RLS)                 |
| AI         | OpenAI GPT-4o-mini (streaming SSE)                 |
| Validation | Zod                                                |
| Testing    | Vitest + fast-check (property-based)               |
| Styling    | React Native StyleSheet (no CSS-in-JS library)     |

## License

Private project. All rights reserved.
