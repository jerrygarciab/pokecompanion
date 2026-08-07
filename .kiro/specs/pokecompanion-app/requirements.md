# Requirements Document

## Introduction

PokéCompanion is a cross-platform companion app for Pokémon trainers that unifies three core features: a Pokédex powered by PokeAPI, a conversational AI team builder with inline team cards and tap-to-select interactions, and a conversational AI battle assistant for real-time strategy. The app targets iOS, Android (via PWA), and desktop web, built with Expo + Expo Router, Vercel serverless functions, Supabase (auth + DB), and OpenAI GPT-4o-mini. It follows a mobile-first, offline-capable, growth-ready architecture with feature flags for scaling from personal to public use.

## Glossary

- **App**: The PokéCompanion cross-platform application (Expo Web PWA + native shells)
- **Pokedex_Module**: The feature module responsible for browsing, searching, and displaying Pokémon data
- **Team_Builder_Agent**: The AI-powered conversational agent that helps users construct competitive teams
- **Battle_Assistant_Agent**: The AI-powered conversational agent that provides real-time battle strategy
- **Auth_System**: The authentication and session management subsystem (Supabase Auth)
- **API_Layer**: The Vercel serverless function backend that proxies data, hosts AI logic, and manages CRUD
- **Cache_Layer**: The local-first data persistence layer (TanStack Query with persistence)
- **Feature_Flag_System**: The configuration system that controls feature availability based on environment presets
- **Team_Card**: An interactive UI component displaying a 6-slot team with Pokémon, moves, items, abilities, and EVs
- **Battle_State**: The contextual model maintained by the Battle Assistant tracking revealed Pokémon, known moves, HP estimates, and field conditions
- **RLS**: Row Level Security — Supabase Postgres policies ensuring users can only access their own data
- **MCP_Server**: The Model Context Protocol server providing PokeAPI data access to AI agents

## Requirements

### Requirement 1: User Authentication

**User Story:** As a Pokémon trainer, I want to sign in to PokéCompanion securely, so that my teams and battle history are saved to my account.

#### Acceptance Criteria

1. WHEN a user submits valid email and password credentials, THE Auth_System SHALL authenticate the user and issue a session token within 3 seconds, where a valid email conforms to standard email format (max 254 characters) and a valid password is between 8 and 128 characters containing at least one uppercase letter, one lowercase letter, and one digit
2. WHEN a user selects Google sign-in, THE Auth_System SHALL complete OAuth authentication and issue a session token within 5 seconds
3. WHILE a user holds a valid session token (not expired and not revoked), THE App SHALL allow access to all authenticated features without re-prompting for credentials, where session tokens have a maximum lifetime of 7 days
4. IF an authentication attempt fails due to invalid credentials, THEN THE Auth_System SHALL return a generic error message indicating that the email or password is incorrect without revealing which field is invalid
5. IF a session token expires, THEN THE Auth_System SHALL redirect the user to the sign-in screen and clear local session data within 1 second of detecting expiration
6. THE Auth_System SHALL store session tokens using secure cookies (HttpOnly, SameSite, Secure flags)
7. IF a user fails authentication 5 consecutive times within a 15-minute window, THEN THE Auth_System SHALL temporarily lock the account for 15 minutes and display a message indicating the account is locked due to too many failed attempts
8. IF a user submits credentials that do not meet the email format or password length requirements, THEN THE Auth_System SHALL reject the submission and display a message indicating which validation rules are not satisfied

### Requirement 2: Pokédex Browsing and Search

**User Story:** As a Pokémon trainer, I want to browse and search the complete Pokédex with filters, so that I can quickly find Pokémon and view their data.

#### Acceptance Criteria

1. THE Pokedex_Module SHALL display a scrollable, virtualized list of all Pokémon (up to 1025 entries) with name, sprite, and type badges
2. WHEN a user enters a search query of at least 1 character, THE Pokedex_Module SHALL filter the Pokémon list by name within 300ms of the last keystroke
3. WHEN a user applies type, generation, or ability filters, THE Pokedex_Module SHALL display only Pokémon matching all active filter criteria combined with any active search query
4. WHEN a user selects a Pokémon from the list, THE Pokedex_Module SHALL display a detail view containing base stats, type effectiveness chart, evolution chain, movepool, and abilities within 2 seconds
5. WHILE the device viewport width exceeds 768px, THE Pokedex_Module SHALL render a master-detail layout with the list on the left and the detail view on the right
6. WHILE the device viewport width is 768px or less, THE Pokedex_Module SHALL render a stacked layout with list-to-detail navigation
7. IF a search query or active filters return no matching Pokémon, THEN THE Pokedex_Module SHALL display an empty-state message indicating no results were found and suggest clearing filters
8. WHILE Pokémon list data is being fetched, THE Pokedex_Module SHALL display a loading indicator in place of the list content
9. IF the Pokémon list data fails to load and no cached data is available, THEN THE Pokedex_Module SHALL display an error message with a retry action

### Requirement 3: Pokédex Data Sourcing and Caching

**User Story:** As a Pokémon trainer, I want Pokédex data to load quickly and be available offline, so that I can reference Pokémon information at tournaments without reliable connectivity.

#### Acceptance Criteria

1. THE API_Layer SHALL fetch Pokémon data from the MCP_Server and cache responses for a minimum of 24 hours, storing entries keyed by individual Pokémon identifier
2. WHEN a Pokémon data request is received by the API_Layer, THE API_Layer SHALL serve cached data if available and unexpired, bypassing the MCP_Server
3. THE Cache_Layer SHALL persist all previously fetched Pokédex data locally on the device using TanStack Query persistence, retaining entries until explicitly cleared by the user or until device storage limits are reached
4. WHILE the device has no network connectivity, THE Pokedex_Module SHALL serve previously cached Pokémon data from the Cache_Layer and display a visual indicator that the data may not reflect the latest available information
5. IF the MCP_Server returns an error and stale cached data exists for the requested Pokémon, THEN THE API_Layer SHALL serve the stale cached data and log the error to the application logging service
6. IF the MCP_Server returns an error and no cached data exists for the requested Pokémon, THEN THE API_Layer SHALL return an error response indicating that the requested Pokémon data is temporarily unavailable
7. IF the device has no network connectivity and the user requests Pokémon data that has not been previously cached, THEN THE Pokedex_Module SHALL display a message indicating that the requested data is not available offline

### Requirement 4: AI Team Builder Conversation

**User Story:** As a competitive Pokémon trainer, I want to chat with an AI agent to build teams, so that I can get expert suggestions and build viable competitive teams through natural conversation.

#### Acceptance Criteria

1. WHEN a user opens the Team Builder, THE Team_Builder_Agent SHALL display a format selection prompt listing VGC, Smogon OU, Battle Stadium, and casual, and wait for the user's choice before proceeding with suggestions
2. WHEN a user sends a message in the Team Builder chat, THE Team_Builder_Agent SHALL respond within 5 seconds with team-building advice that accounts for the selected format's rules and the current team composition
3. WHEN the Team_Builder_Agent suggests a Pokémon, THE Team_Builder_Agent SHALL include current stats, moves, abilities, and type matchup data retrieved from the MCP_Server in the suggestion
4. WHEN the Team_Builder_Agent suggests a Pokémon, THE Team_Builder_Agent SHALL render an interactive Team_Card inline in the conversation displaying the suggested Pokémon's moveset, item, ability, and EVs
5. WHEN the Team_Builder_Agent renders a suggestion, THE Team_Builder_Agent SHALL display inline action buttons ([Add to Team], [Show Alternatives], [Why?]) alongside the Team_Card
6. WHILE a conversation is active (user has interacted within the last 30 minutes), THE Team_Builder_Agent SHALL maintain context of the current team composition and up to 50 prior messages including all suggestions made
7. IF the Team_Builder_Agent fails to respond within 5 seconds or the AI service is unavailable, THEN THE App SHALL display an error message indicating the service is temporarily unavailable and allow the user to retry the last message
8. WHEN the current team reaches 6 Pokémon, THE Team_Builder_Agent SHALL inform the user that the team is full and offer to review the team composition or replace an existing member

### Requirement 5: Team Card Interactions

**User Story:** As a trainer building a team, I want to interact with team cards through taps and action buttons, so that I can manage my team without complex drag-and-drop gestures.

#### Acceptance Criteria

1. WHEN a user taps an empty slot on the Team_Card, THE App SHALL open a Pokémon search interface for slot selection within 500ms
2. WHEN a user selects a Pokémon from search results, THE App SHALL populate the tapped slot with the selected Pokémon and its default set sourced from the MCP_Server (4 moves, 1 held item, 1 ability, and a 508-total EV spread for the selected competitive format)
3. WHEN a user taps a filled slot on the Team_Card, THE App SHALL display an edit sheet with options to change moves (up to 4), item, ability, EVs (each stat 0–252, total not exceeding 508), or remove the Pokémon from the slot
4. WHEN a user taps the [Add to Team] inline action button from the Team_Builder_Agent, THE App SHALL add the suggested Pokémon to the first empty slot on the Team_Card and visually confirm the addition
5. WHEN a user taps the [Show Alternatives] inline action button, THE App SHALL send a request to the Team_Builder_Agent and display alternative Pokémon suggestions within 5 seconds
6. WHEN a user taps the [Why?] inline action button, THE App SHALL send a request to the Team_Builder_Agent and display an explanation for the suggestion within 5 seconds
7. IF a user attempts to add a Pokémon when all 6 slots on the Team_Card are filled, THEN THE App SHALL display a message indicating the team is full and prompt the user to remove or replace an existing Pokémon
8. THE Team_Card SHALL display a type coverage analysis showing offensive coverage (how many types the team can hit super-effectively) and defensive weaknesses (types that hit 2 or more team members super-effectively)
9. WHILE the device viewport width exceeds 768px, THE App SHALL display a persistent team card summary panel to the right of the chat

### Requirement 6: Team Persistence

**User Story:** As a trainer, I want to save and load multiple teams, so that I can maintain different teams for different formats and switch between them.

#### Acceptance Criteria

1. WHEN a user saves a team, THE App SHALL persist the team (name of 1–50 characters, format, 1–6 Pokémon each with up to 4 moves, item, ability, and EVs totaling no more than 510) to the Supabase database associated with the user account within 3 seconds
2. WHEN a user opens the team list, THE App SHALL display all saved teams (up to 50 per user) with name and format label
3. WHEN a user selects a saved team, THE App SHALL load the full team data into the active Team_Card for viewing or editing within 2 seconds
4. WHEN a user deletes a team, THE App SHALL display a confirmation prompt before removal; upon user confirmation, THE App SHALL remove the team from the database
5. THE Cache_Layer SHALL persist saved teams locally so they are accessible offline
6. WHEN connectivity is restored after offline edits, THE Cache_Layer SHALL sync local team changes to the Supabase database using a last-write-wins strategy based on modification timestamps
7. IF a team save fails due to network error or validation failure, THEN THE App SHALL retain the team data locally, display an error message indicating the save did not complete, and retry on next connectivity restoration
8. IF a user attempts to save a team with a name that already exists in their account, THEN THE App SHALL prompt the user to overwrite the existing team or choose a different name

### Requirement 7: AI Battle Assistant Conversation

**User Story:** As a trainer in an active battle, I want real-time AI advice through a chat interface, so that I can make optimal decisions quickly during competitive matches.

#### Acceptance Criteria

1. WHEN a user starts a battle session, THE Battle_Assistant_Agent SHALL prompt the user to select a saved team for the session and display the list of saved teams within 2 seconds
2. IF the user has no saved teams when starting a battle session, THEN THE Battle_Assistant_Agent SHALL display a message indicating that a saved team is required and provide navigation to the Team Builder
3. WHEN a user describes a battle event in natural language, THE Battle_Assistant_Agent SHALL respond within 3 seconds with an actionable recommendation (optimal move, switch suggestion, or prediction)
4. IF the Battle_Assistant_Agent fails to respond within 3 seconds, THEN THE Battle_Assistant_Agent SHALL display a loading indicator and deliver the response within a maximum of 10 seconds, or display an error message indicating the request timed out
5. THE Battle_Assistant_Agent SHALL have access to the MCP_Server for type matchups, move data, and speed tier calculations
6. WHILE a battle session is active, THE Battle_Assistant_Agent SHALL maintain Battle_State context (up to 6 revealed opponent Pokémon, known moves per Pokémon, estimated HP percentages, and field conditions including weather, terrain, entry hazards, and screens)
7. THE Battle_Assistant_Agent SHALL format initial recommendation responses in 280 characters or fewer, with an optional [Explain More] button for detailed reasoning
8. WHEN a user taps the [Explain More] button, THE Battle_Assistant_Agent SHALL display the full reasoning (type matchup analysis, damage calculations, or prediction logic) below the initial recommendation within 3 seconds
9. IF the user provides ambiguous or incomplete battle information, THEN THE Battle_Assistant_Agent SHALL ask a single clarifying question before making a recommendation

### Requirement 8: Battle State Management

**User Story:** As a trainer, I want the Battle Assistant to track the full battle state, so that its recommendations account for everything that has happened in the match.

#### Acceptance Criteria

1. WHEN an opponent reveals a new Pokémon, THE Battle_Assistant_Agent SHALL add it to the tracked opponent team in the Battle_State, up to a maximum of 6 Pokémon per opponent team
2. WHEN an opponent uses a move, THE Battle_Assistant_Agent SHALL record the move as known for that Pokémon in the Battle_State, up to a maximum of 4 known moves per Pokémon
3. WHEN damage is dealt, THE Battle_Assistant_Agent SHALL update estimated HP values in the Battle_State as a percentage (0–100%) based on the user's natural language description of damage dealt or remaining health
4. WHILE the device viewport width exceeds 768px, THE App SHALL display a persistent battle state sidebar showing the user's team, opponent's revealed Pokémon, and active field conditions (weather, terrain, entry hazards, screens, and speed modifiers such as Tailwind or Trick Room)
5. WHILE the device viewport width is 768px or less, THE App SHALL make the battle state accessible via a swipe gesture or button
6. WHEN a battle session ends, THE Battle_Assistant_Agent SHALL clear the Battle_State and disassociate it from the active conversation context
7. IF the user provides battle information that contradicts the current Battle_State, THEN THE Battle_Assistant_Agent SHALL ask the user to confirm the correction before updating the Battle_State

### Requirement 9: Security and Data Protection

**User Story:** As a user, I want my data to be protected and my interactions to be secure, so that my account and teams cannot be accessed or modified by others.

#### Acceptance Criteria

1. THE API_Layer SHALL validate all incoming request bodies against Zod schemas before processing, rejecting payloads that exceed 1MB in size
2. IF a request body fails Zod schema validation, THEN THE API_Layer SHALL reject the request with a 400 status code and a response body indicating which fields failed validation, without processing the request further
3. THE API_Layer SHALL enforce RLS policies ensuring users can only read and modify their own data
4. IF a request attempts to access or modify data belonging to another user, THEN THE API_Layer SHALL reject the request with a 403 status code and return no data from the target resource
5. THE API_Layer SHALL apply rate limiting to AI endpoints (configurable via Feature_Flag_System, default 20 requests per minute)
6. THE API_Layer SHALL restrict CORS to the registered app domain only
7. THE API_Layer SHALL strip markdown code fences, system-role keywords, and instruction-override phrases from all user input before passing it to AI agents to mitigate prompt injection
8. THE API_Layer SHALL enforce a token budget per AI request to prevent runaway API costs
9. IF a request fails rate limiting, THEN THE API_Layer SHALL return a 429 status code with a Retry-After header indicating the number of seconds until the next request is permitted

### Requirement 10: Feature Flag Configuration

**User Story:** As the app operator, I want a single environment variable to control the entire security and feature posture, so that I can scale from personal use to friends to public without code changes.

#### Acceptance Criteria

1. THE Feature_Flag_System SHALL recognize exactly three valid APP_ENV values: "personal", "friends", and "public"
2. WHEN the APP_ENV environment variable is set to a valid preset, THE Feature_Flag_System SHALL load and enforce all feature toggles from that preset before the application serves any request
3. WHILE the preset is "personal", THE Feature_Flag_System SHALL disable email verification, 2FA, per-user rate limiting, abuse detection, audit logging, and team sharing
4. WHILE the preset is "friends", THE Feature_Flag_System SHALL enable email verification, per-user rate limiting, and team sharing while keeping 2FA, abuse detection, and audit logging disabled
5. WHILE the preset is "public", THE Feature_Flag_System SHALL enable email verification, 2FA, per-user rate limiting, abuse detection, audit logging, and team sharing
6. IF the APP_ENV variable is not set or contains a value other than "personal", "friends", or "public", THEN THE Feature_Flag_System SHALL default to the "personal" preset and log a warning indicating the fallback
7. WHEN the APP_ENV variable is changed, THE Feature_Flag_System SHALL require an application restart for the new preset to take effect

### Requirement 11: Offline-First Architecture

**User Story:** As a trainer at a tournament with spotty Wi-Fi, I want the app to work offline for core features, so that I can reference my teams and Pokédex data without connectivity.

#### Acceptance Criteria

1. THE Cache_Layer SHALL persist Pokédex data and saved teams to local device storage, retaining cached data for a maximum of 7 days before requiring a refresh on next connectivity
2. WHILE the device has no network connectivity, THE App SHALL allow browsing cached Pokédex data and viewing saved teams
3. WHILE the device has no network connectivity, THE App SHALL display a persistent visual indicator (visible on all screens) that the app is in offline mode
4. WHILE the device has no network connectivity, THE App SHALL disable AI-powered features (Team Builder chat and Battle Assistant) with a message explaining that network connectivity is required for AI features
5. WHEN connectivity is restored, THE Cache_Layer SHALL synchronize any locally queued changes to the Supabase database within 30 seconds of detecting restored connectivity
6. IF synchronization fails after connectivity is restored, THEN THE Cache_Layer SHALL retry synchronization up to 3 times with exponential backoff, and display an error indicator to the user if all retries are exhausted while preserving the queued changes locally
7. IF a synchronization conflict occurs between local changes and server data, THEN THE Cache_Layer SHALL apply a last-write-wins strategy based on timestamp and notify the user that a conflict was resolved

### Requirement 12: Responsive Layout System

**User Story:** As a user on any device, I want the app layout to adapt intelligently to my screen size, so that I get an optimal experience whether on a phone at a tournament or a desktop at home.

#### Acceptance Criteria

1. THE App SHALL determine the layout mode using viewport width breakpoints: viewports below 768px render in mobile mode, viewports of 768px and above render in desktop mode
2. WHILE in desktop mode, THE App SHALL render multi-panel layouts: master-detail (list panel and detail panel side by side) for Pokédex, chat panel plus team sidebar for Team Builder, and chat panel plus battle state sidebar for Battle Assistant, where each panel occupies a minimum of 320px width
3. WHILE in mobile mode, THE App SHALL render single-panel stacked layouts where the user navigates between views using bottom tab navigation or a back button to return to the previous view
4. WHEN the viewport width changes (orientation change or window resize), THE App SHALL adapt the layout within 100ms while preserving current input field values, chat scroll position, selected Pokémon or team slot, and navigation history
5. WHEN the viewport width crosses the 768px breakpoint during a resize, THE App SHALL transition between mobile and desktop layouts without triggering a full page reload or unmounting active chat conversations

### Requirement 13: AI Agent Token and Cost Management

**User Story:** As the app operator, I want AI costs to stay predictable and bounded, so that usage does not generate unexpected charges.

#### Acceptance Criteria

1. THE API_Layer SHALL enforce a maximum output token budget per AI request (configurable, default 4096 output tokens) by setting the LLM provider's max_tokens parameter to the configured limit
2. THE API_Layer SHALL enforce a maximum AI requests per day per user (configurable via Feature_Flag_System, default values: personal=500, friends=200, public=100), where the daily counter resets at 00:00 UTC
3. IF an AI request produces a response that reaches the output token limit, THEN THE API_Layer SHALL return the truncated response and append a message indicating the response was trimmed due to length constraints
4. IF a user exceeds their daily AI request limit, THEN THE API_Layer SHALL reject the request with a 429 status and a message indicating the daily limit has been reached and the UTC time when the limit resets
5. THE API_Layer SHALL log the following fields per AI request for cost monitoring: user ID, timestamp, request endpoint (team-builder or battle-assistant), input token count, output token count, and total token count
6. IF the AI provider returns an error or times out (no response within 30 seconds), THEN THE API_Layer SHALL return an error response indicating the AI service is temporarily unavailable and SHALL NOT count the failed request against the user's daily limit
