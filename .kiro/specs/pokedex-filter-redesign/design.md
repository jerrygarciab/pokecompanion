# Design Document: Pokédex Filter Redesign

## Overview

This design describes the refactoring of the `FilterChips` component from a single horizontal `ScrollView` containing all filter categories into a multi-row, responsive layout with three independently scrollable rows (Type, Generation, Ability). It adds type-colored chip backgrounds with WCAG-compliant contrast, an ability search autocomplete powered by a new backend endpoint, and responsive desktop wrapping via the existing `useBreakpoint` hook.

The redesign maintains the existing `ActiveFilters` interface and `onFilterChange` callback contract, ensuring zero changes to the parent Pokédex screen's data-fetching logic.

### Goals

- Improve discoverability by separating filter categories into dedicated rows
- Add visual type identity through colored chip backgrounds
- Enable searching all 250+ abilities via autocomplete
- Adapt layout for mobile (horizontal scroll) and desktop (wrap)
- Maintain full accessibility compliance (WCAG 2.1 AA)

### Non-Goals

- Changing the Pokémon list filtering/fetching logic
- Adding multi-select within a single category
- Redesigning the SearchBar component
- Adding animation/transitions to filter interactions

## Architecture

The redesigned filter system spans two layers: a frontend component tree and a backend API endpoint for ability data.

```mermaid
graph TD
    subgraph Frontend
        PS[PokedexScreen] --> FC[FilterChips]
        FC --> TR[FilterRow - Type]
        FC --> GR[FilterRow - Generation]
        FC --> AR[FilterRow - Ability]
        TR --> TC[TypeChip x18]
        GR --> GC[Chip x9]
        AR --> AC[Chip x9]
        AR --> ASI[AbilitySearchInput]
        ASI --> DD[AutocompleteDropdown]
    end

    subgraph Backend
        AE[api/pokemon/abilities.ts] --> PA[pokeapi.ts - getAllAbilities]
        PA --> PAPI[PokeAPI /ability?limit=400]
    end

    ASI -- "fetch on 2+ chars, debounced 300ms" --> AE
```

### Component Hierarchy

```
FilterChips (orchestrator)
├── FilterRow (type="type")
│   ├── SectionLabel "Type"
│   └── TypeChip x18 (colored backgrounds)
├── FilterRow (type="generation")
│   ├── SectionLabel "Gen"
│   └── Chip x9 (standard style)
└── FilterRow (type="ability")
    ├── SectionLabel "Ability"
    ├── Chip x9 (common abilities)
    └── AbilitySearchInput
        └── AutocompleteDropdown (portal/absolute positioned)
```

### Key Architectural Decisions

1. **Flat component files (no nested directories)**: The codebase uses flat `components/` structure. New sub-components (`FilterRow`, `TypeChip`, `AbilitySearchInput`) will be added as separate files in `components/`.

2. **Shared type colors**: Extract `TYPE_COLORS` from `TypeBadge.tsx` into `lib/typeColors.ts`. Both `TypeBadge` and `TypeChip` import from the shared module. This avoids duplication and ensures color consistency.

3. **Contrast utility in `lib/`**: A new `lib/colorContrast.ts` module provides WCAG contrast calculation and text color adjustment. This is a pure utility with no React dependencies — easy to test.

4. **Backend abilities endpoint**: New `api/pokemon/abilities.ts` endpoint uses the existing `cachedFetch` pattern from `pokeapi.ts` with 24h TTL. Returns the full ability name list. Frontend fetches this once and filters client-side for the autocomplete.

5. **TanStack Query for ability data**: The ability list is fetched once with `useQuery` (staleTime: Infinity for the session) and filtered client-side in the autocomplete. No per-keystroke API calls.

6. **Dropdown z-index handling**: The autocomplete dropdown uses `position: 'absolute'` with `zIndex: 1000` and renders within the `FilterChips` container. Since `FilterChips` sits above the FlatList in the component tree, the dropdown naturally overlays the list.

## Components and Interfaces

### Public Interface (unchanged contract)

```typescript
// components/FilterChips.tsx - exported types remain the same
export interface ActiveFilters {
  type: string | null;
  generation: string | null;
  ability: string | null;
}

interface FilterChipsProps {
  activeFilters: ActiveFilters;
  onFilterChange: (filters: ActiveFilters) => void;
}
```

### FilterChips (orchestrator)

```typescript
// components/FilterChips.tsx
interface FilterChipsProps {
  activeFilters: ActiveFilters;
  onFilterChange: (filters: ActiveFilters) => void;
}

// Renders three FilterRow components stacked vertically.
// Uses useBreakpoint() to pass layout mode to children.
// Manages chip press handlers that produce updated ActiveFilters.
```

### FilterRow

```typescript
// components/FilterRow.tsx
interface FilterRowProps {
  label: string;
  isDesktop: boolean;
  accessibilityLabel: string;
  children: React.ReactNode;
}

// On mobile: wraps children in horizontal ScrollView
// On desktop: wraps children in View with flexWrap: 'wrap', gap: 8
// Renders section label with accessible group role
```

### TypeChip

```typescript
// components/TypeChip.tsx
interface TypeChipProps {
  type: string;          // e.g. "fire"
  label: string;         // e.g. "Fire"
  isActive: boolean;
  onPress: () => void;
}

// Renders a chip with type-colored background.
// Unselected: 15% opacity background, full color text
// Active: full color background, white text (adjusted for contrast)
// Uses getAccessibleTextColor() from lib/colorContrast.ts
```

### AbilitySearchInput

```typescript
// components/AbilitySearchInput.tsx
interface AbilitySearchInputProps {
  onSelectAbility: (ability: string) => void;
}

// TextInput with autocomplete dropdown.
// Fetches ability list via TanStack Query (once, cached).
// Debounces input by 300ms, filters client-side.
// Shows max 10 results. Dismisses on outside tap or Escape.
// Announces result count via accessibilityLiveRegion.
```

### AutocompleteDropdown

```typescript
// components/AutocompleteDropdown.tsx
interface AutocompleteDropdownProps {
  results: string[];
  visible: boolean;
  onSelect: (value: string) => void;
  onDismiss: () => void;
  noResultsMessage?: string;
}

// Positioned absolutely below the input.
// FlatList with max 10 items.
// Pressable items with accessible labels.
// "No abilities found" message when results is empty.
```

### Shared Utilities

```typescript
// lib/typeColors.ts
export const TYPE_COLORS: Record<string, string> = { /* 18 types → hex colors */ };

// lib/colorContrast.ts
export function hexToRgb(hex: string): { r: number; g: number; b: number };
export function relativeLuminance(r: number, g: number, b: number): number;
export function contrastRatio(color1: string, color2: string): number;
export function getAccessibleTextColor(background: string, preferredText: string): string;
```

### Backend Endpoint

```typescript
// api/pokemon/abilities.ts
// GET /api/pokemon/abilities?q=<search>
// Returns: { abilities: string[] }
// When q is provided: filters ability names case-insensitively
// When q is omitted: returns all ability names
// Uses cachedFetch with 24h TTL from pokeapi.ts
```

## Data Models

### Client-Side State

```typescript
// ActiveFilters (existing, unchanged)
interface ActiveFilters {
  type: string | null;       // e.g. "fire" or null
  generation: string | null; // e.g. "3" or null
  ability: string | null;    // e.g. "intimidate" or null
}

// Internal state for AbilitySearchInput
interface AbilitySearchState {
  query: string;                 // Current text in the input
  debouncedQuery: string;        // Query after 300ms debounce
  isDropdownVisible: boolean;    // Whether dropdown is shown
  filteredResults: string[];     // Max 10 matching ability names
}
```

### Server-Side Data (Ability Endpoint)

```typescript
// Response shape from GET /api/pokemon/abilities
interface AbilityListResponse {
  abilities: string[];  // Array of ability name slugs, e.g. ["adaptability", "aftermath", ...]
}

// PokeAPI raw response shape (internal)
interface RawAbilityListResponse {
  count: number;
  results: Array<{ name: string; url: string }>;
}
```

### Type Colors Data (shared constant)

```typescript
// lib/typeColors.ts
export const TYPE_COLORS: Record<string, string> = {
  normal: '#A8A77A',
  fire: '#EE8130',
  water: '#6390F0',
  electric: '#F7D02C',
  grass: '#7AC74C',
  ice: '#96D9D6',
  fighting: '#C22E28',
  poison: '#A33EA1',
  ground: '#E2BF65',
  flying: '#A98FF3',
  psychic: '#F95587',
  bug: '#A6B91A',
  rock: '#B6A136',
  ghost: '#735797',
  dragon: '#6F35FC',
  dark: '#705746',
  steel: '#B7B7CE',
  fairy: '#D685AD',
};
```

### Chip Data Constants

```typescript
// Within FilterChips.tsx (moved from current implementation)
const POKEMON_TYPES: FilterOption[] = [/* 18 types */];
const GENERATIONS: FilterOption[] = [/* Gen 1..9 */];
const COMMON_ABILITIES: FilterOption[] = [
  'intimidate', 'levitate', 'sturdy', 'drizzle',
  'drought', 'sand-stream', 'snow-warning', 'protean', 'adaptability'
];
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Type chip color formula

*For any* Pokémon type and *any* selection state (active or unselected), the rendered chip background and text colors SHALL follow the deterministic formula: unselected = (TYPE_COLORS[type] at 15% opacity background, TYPE_COLORS[type] as text), active = (TYPE_COLORS[type] as background, #FFFFFF as text), with text color adjusted only by the contrast utility if needed.

**Validates: Requirements 3.1, 3.2, 3.3**

### Property 2: Contrast ratio invariant

*For any* type color from the TYPE_COLORS palette and *for any* chip state (active or unselected), the contrast ratio between the rendered text color and the rendered background color SHALL be at least 4.5:1, as computed by the WCAG 2.1 relative luminance formula.

**Validates: Requirements 3.4, 3.5**

### Property 3: Ability search filter correctness

*For any* ability list and *any* query string of 2 or more characters, the filtered results SHALL satisfy: (a) every result contains the query as a case-insensitive substring, (b) no ability in the source list that contains the query is excluded from the untruncated results, and (c) the returned list contains at most 10 items.

**Validates: Requirements 4.2, 4.3**

### Property 4: Filter toggle state transitions

*For any* category (type, generation, ability) and *any* chip value in that category, toggling (pressing) the chip SHALL produce the following state transitions: if the chip was inactive, it becomes active and its value is set; if the chip was already active, it becomes inactive and the category value becomes null; if a different chip in the same category was active, it becomes inactive and the pressed chip becomes active.

**Validates: Requirements 5.1, 5.2, 5.3, 5.5**

### Property 5: Single active filter per category invariant

*For any* sequence of chip toggle interactions across all three categories, the resulting ActiveFilters state SHALL have at most one non-null value per category at all times. That is, after any interaction, `activeFilters.type` is either null or exactly one type value, and the same for generation and ability.

**Validates: Requirements 5.4**

### Property 6: Accessibility label format invariant

*For any* chip with category C (one of "type", "generation", "ability") and display value V, the chip's accessibilityLabel SHALL equal the string `"Filter by {C}: {V}"` and its accessibilityState.selected SHALL equal `true` if and only if the chip's value matches the current ActiveFilters value for category C.

**Validates: Requirements 7.2, 7.3**

## Error Handling

### API Errors (Ability Endpoint)

| Scenario | Behavior |
|----------|----------|
| `GET /api/pokemon/abilities` returns 5xx | Serve stale cache if available (existing `cachedFetch` pattern). If no cache, return 503 with descriptive error message. |
| PokeAPI rate limit hit | Same stale-serve behavior. Log warning server-side. |
| Network timeout fetching abilities | TanStack Query retries (default 3 retries with exponential backoff). AbilitySearchInput shows input without autocomplete functionality until data loads. |

### Client-Side Errors

| Scenario | Behavior |
|----------|----------|
| Ability list query fails | AbilitySearchInput renders the text input normally but shows "Unable to load abilities" in the dropdown when user types. Does NOT crash the FilterChips component. |
| Invalid ability selected (not in list) | Shouldn't happen via UI (dropdown only shows valid options). If programmatically set, the filter passes through to the API which returns empty results gracefully. |
| Empty/whitespace-only search query | Input debounce + 2-char minimum prevents API calls. Dropdown stays hidden. |

### Component Resilience

- Each `FilterRow` renders independently. If one row's data has issues, the other rows continue functioning.
- The `FilterChips` component wraps the ability search in an error boundary concept: if `AbilitySearchInput` throws during render, it falls back to rendering only the common ability chips (graceful degradation).
- `getAccessibleTextColor` always returns a valid color string. If input is malformed, it falls back to `#000000` (black text) which is safe on any light background.

## Testing Strategy

### Property-Based Tests (fast-check)

The project will use [fast-check](https://github.com/dubzzz/fast-check) for property-based testing, integrated with the existing Vitest test runner.

Each correctness property maps to a dedicated property-based test with minimum 100 iterations:

| Property | Module Under Test | Generator Strategy |
|----------|------------------|-------------------|
| 1: Type chip color formula | `lib/typeColors.ts` + `TypeChip` render logic | Arbitrary type from 18-element set × boolean (active/inactive) |
| 2: Contrast ratio invariant | `lib/colorContrast.ts` | All 18 type colors × 2 states (36 combinations, exhaustive) |
| 3: Ability search filter | filter function extracted from `AbilitySearchInput` | Arbitrary strings (2+ chars) × arbitrary ability lists (1-300 items) |
| 4: Filter toggle transitions | `handlePress` logic extracted as pure function | Arbitrary ActiveFilters × arbitrary chip press events |
| 5: Single active invariant | Same as Property 4 | Sequences of 1-50 random toggle actions |
| 6: Accessibility labels | Render helper or label-generation function | Arbitrary category × arbitrary value string |

**Configuration:**
- Minimum 100 iterations per property test
- Each test tagged: `// Feature: pokedex-filter-redesign, Property {N}: {title}`
- Tests located in `__tests__/filterChips/` directory

### Unit Tests (example-based)

| Area | Tests |
|------|-------|
| `lib/colorContrast.ts` | Known color pairs with pre-calculated expected contrast ratios. Edge cases: white-on-white, black-on-black. |
| `lib/typeColors.ts` | Verify all 18 types present, all values are valid hex strings. |
| `AbilitySearchInput` | Debounce triggers after 300ms. Dropdown dismisses on Escape. Focus returns after selection. |
| `FilterRow` | Mobile renders ScrollView, desktop renders wrapping View. |
| `api/pokemon/abilities.ts` | Returns 200 with ability array. Handles query param filtering. Returns 503 on upstream failure without cache. |

### Integration Tests

| Scenario | Approach |
|----------|----------|
| Full FilterChips render on mobile | React Native Testing Library: render at 375px width, verify 3 scroll containers present. |
| Full FilterChips render on desktop | Render at 1024px width, verify flex-wrap layout, no scroll containers. |
| Ability search end-to-end | Mock API, type query, verify dropdown appears with correct filtered results, select one, verify callback fired. |
| Filter interaction with PokedexScreen | Render PokedexScreen, tap type chip, verify `onFilterChange` called and list re-fetches with correct params. |

### Accessibility Tests

- Verify all chips have correct `accessibilityRole="button"` and `accessibilityLabel` format
- Verify filter rows have `accessibilityRole="toolbar"`
- Verify live region announcement when autocomplete results appear
- WCAG contrast: covered by Property 2 (exhaustive over all 36 type×state combinations)

