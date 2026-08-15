# Implementation Plan: Pokédex Filter Redesign

## Overview

Refactor the `FilterChips` component from a single horizontal ScrollView into a multi-row, responsive filter layout with type-colored chips, ability search autocomplete, and WCAG-compliant contrast. Implementation proceeds bottom-up: shared utilities first, then individual components, then orchestrator refactor, and finally backend endpoint + wiring.

## Tasks

- [x] 1. Create shared utility modules
  - [x] 1.1 Extract TYPE_COLORS into `lib/typeColors.ts`
    - Create `lib/typeColors.ts` exporting the `TYPE_COLORS` record with all 18 Pokémon type hex colors
    - Export the type as `Record<string, string>`
    - _Requirements: 3.1_

  - [x] 1.2 Create `lib/colorContrast.ts` with WCAG contrast utilities
    - Implement `hexToRgb(hex: string): { r: number; g: number; b: number }`
    - Implement `relativeLuminance(r: number, g: number, b: number): number`
    - Implement `contrastRatio(color1: string, color2: string): number`
    - Implement `getAccessibleTextColor(background: string, preferredText: string): string` that adjusts text color to meet 4.5:1 minimum contrast
    - Fallback to `#000000` on malformed input
    - _Requirements: 3.4, 3.5_

  - [x] 1.3 Write property tests for color contrast (Property 2)
    - **Property 2: Contrast ratio invariant**
    - For all 18 type colors × 2 states (active/unselected), verify the computed contrast ratio between text and background is at least 4.5:1
    - Exhaustive over all 36 combinations
    - Test file: `__tests__/filterChips/colorContrast.property.test.ts`
    - **Validates: Requirements 3.4, 3.5**

  - [x] 1.4 Write unit tests for `lib/colorContrast.ts`
    - Test known color pairs with pre-calculated expected contrast ratios
    - Test edge cases: white-on-white, black-on-black, malformed hex input fallback
    - Test file: `__tests__/lib/colorContrast.test.ts`
    - _Requirements: 3.4, 3.5_

- [x] 2. Create FilterRow component
  - [x] 2.1 Create `components/FilterRow.tsx`
    - Implement `FilterRowProps` interface with `label`, `isDesktop`, `accessibilityLabel`, `children`
    - On mobile (`isDesktop=false`): wrap children in horizontal `ScrollView` with `showsHorizontalScrollIndicator={false}`
    - On desktop (`isDesktop=true`): wrap children in `View` with `flexWrap: 'wrap'` and `gap: 8`
    - Render section label with smaller font, bold weight, lower-contrast color
    - Set `accessibilityRole="toolbar"` on the row container
    - _Requirements: 1.2, 1.3, 6.1, 6.2, 6.3, 7.1, 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 2.2 Write unit tests for FilterRow
    - Verify mobile renders ScrollView, desktop renders wrapping View
    - Verify section label is rendered with correct text
    - Verify accessibility role is "toolbar"
    - Test file: `__tests__/components/FilterRow.test.tsx`
    - _Requirements: 1.2, 1.3, 6.1, 6.3, 7.1_

- [x] 3. Create TypeChip component
  - [x] 3.1 Create `components/TypeChip.tsx`
    - Implement `TypeChipProps` interface with `type`, `label`, `isActive`, `onPress`
    - Import `TYPE_COLORS` from `lib/typeColors.ts`
    - Import `getAccessibleTextColor` from `lib/colorContrast.ts`
    - Unselected state: 15% opacity background of type color, full type color as text
    - Active state: full type color as background, white (#FFFFFF) text adjusted for contrast
    - Set `accessibilityRole="button"`, `accessibilityLabel="Filter by type: {label}"`, `accessibilityState={{ selected: isActive }}`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 7.2, 7.3_

  - [x] 3.2 Write property tests for TypeChip color formula (Property 1)
    - **Property 1: Type chip color formula**
    - For any Pokémon type × boolean (active/inactive), verify rendered chip background and text follow the deterministic formula
    - Minimum 100 iterations using fast-check arbitrary from 18-element set × boolean
    - Test file: `__tests__/filterChips/typeChipColor.property.test.ts`
    - **Validates: Requirements 3.1, 3.2, 3.3**

  - [x] 3.3 Write property tests for accessibility labels (Property 6)
    - **Property 6: Accessibility label format invariant**
    - For any category and value, verify accessibilityLabel equals "Filter by {category}: {value}" and accessibilityState.selected matches active state
    - Test file: `__tests__/filterChips/accessibilityLabels.property.test.ts`
    - **Validates: Requirements 7.2, 7.3**

- [x] 4. Checkpoint - Verify utilities and base components
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Create backend abilities endpoint
  - [x] 5.1 Add `getAllAbilities()` function to `api/_lib/pokeapi.ts`
    - Fetch from `https://pokeapi.co/api/v2/ability?limit=400`
    - Use existing `cachedFetch` pattern with 24h TTL
    - Return array of ability name slugs (strings)
    - _Requirements: 4.1, 4.2_

  - [x] 5.2 Create `api/pokemon/abilities.ts` endpoint
    - Handle `GET /api/pokemon/abilities?q=<search>`
    - When `q` is provided: filter ability names case-insensitively
    - When `q` is omitted: return all ability names
    - Return shape: `{ abilities: string[] }`
    - Return 503 on upstream failure without cache
    - _Requirements: 4.1, 4.2, 4.3, 4.6_

  - [x] 5.3 Write unit tests for abilities endpoint
    - Test returns 200 with ability array
    - Test query param filtering
    - Test returns 503 on upstream failure without cache
    - Test file: `__tests__/api/abilities.test.ts`
    - _Requirements: 4.2, 4.3, 4.6_

- [x] 6. Create AutocompleteDropdown component
  - [x] 6.1 Create `components/AutocompleteDropdown.tsx`
    - Implement `AutocompleteDropdownProps` with `results`, `visible`, `onSelect`, `onDismiss`, `noResultsMessage`
    - Position absolutely below the input with `zIndex: 1000`
    - Render FlatList with max 10 items
    - Pressable items with accessible labels
    - Show "No abilities found" when results is empty and visible is true
    - Dismiss on outside tap or Escape
    - _Requirements: 4.3, 4.6, 4.8_

- [x] 7. Create AbilitySearchInput component
  - [x] 7.1 Create `components/AbilitySearchInput.tsx`
    - Implement `AbilitySearchInputProps` with `onSelectAbility`
    - TextInput with placeholder "Search abilities..."
    - Fetch ability list via TanStack Query (`useQuery` with `staleTime: Infinity`)
    - Debounce input by 300ms, filter client-side (case-insensitive substring match, 2+ chars minimum)
    - Show max 10 results in `AutocompleteDropdown`
    - On selection: invoke `onSelectAbility`, clear input, dismiss dropdown
    - Set `accessibilityLabel="Search abilities"` and `accessibilityRole="search"`
    - Announce result count via `accessibilityLiveRegion` ("{count} suggestions available")
    - Move focus back to input after selection
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 7.4, 7.5, 7.6_

  - [x] 7.2 Write property tests for ability search filter (Property 3)
    - **Property 3: Ability search filter correctness**
    - Extract filter logic as pure function; for any ability list × query (2+ chars), verify: (a) every result contains query case-insensitively, (b) no qualifying ability is excluded from untruncated results, (c) at most 10 items returned
    - Minimum 100 iterations using fast-check arbitrary strings and ability lists
    - Test file: `__tests__/filterChips/abilitySearchFilter.property.test.ts`
    - **Validates: Requirements 4.2, 4.3**

  - [x] 7.3 Write unit tests for AbilitySearchInput
    - Test debounce triggers after 300ms
    - Test dropdown dismisses on Escape
    - Test focus returns after selection
    - Test file: `__tests__/components/AbilitySearchInput.test.tsx`
    - _Requirements: 4.2, 4.4, 4.7, 4.8, 7.6_

- [x] 8. Refactor FilterChips orchestrator
  - [x] 8.1 Refactor `components/FilterChips.tsx` to use multi-row layout
    - Import `useBreakpoint` hook to determine mobile vs desktop layout
    - Render three `FilterRow` components stacked vertically: Type, Generation, Ability
    - Type row: render `TypeChip` for each of 18 types
    - Generation row: render standard chips (Gen 1–9)
    - Ability row: render common ability chips + `AbilitySearchInput`
    - Maintain existing `ActiveFilters` interface and `onFilterChange` callback contract
    - Wire chip press handlers to produce updated `ActiveFilters` (single active per category, toggle behavior)
    - Ensure filter rows remain above FlatList (not inside scrollable list content)
    - Ensure combined filter height does not exceed 300px on desktop
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.1, 2.2, 2.3, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 6.1, 6.2, 6.3, 6.4_

  - [x] 8.2 Write property tests for filter toggle state transitions (Property 4)
    - **Property 4: Filter toggle state transitions**
    - Extract `handlePress` logic as pure function; for any ActiveFilters × chip press event, verify correct transitions: inactive→active, active→inactive (null), different active→swap
    - Minimum 100 iterations
    - Test file: `__tests__/filterChips/filterToggle.property.test.ts`
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.5**

  - [x] 8.3 Write property tests for single active filter invariant (Property 5)
    - **Property 5: Single active filter per category invariant**
    - For sequences of 1–50 random toggle actions, verify resulting ActiveFilters has at most one non-null value per category at all times
    - Minimum 100 iterations
    - Test file: `__tests__/filterChips/singleActiveInvariant.property.test.ts`
    - **Validates: Requirements 5.4**

- [x] 9. Update TypeBadge to use shared type colors
  - [x] 9.1 Update `components/TypeBadge.tsx` to import from `lib/typeColors.ts`
    - Remove the inline `TYPE_COLORS` constant
    - Import `TYPE_COLORS` from `../lib/typeColors`
    - No other behavior changes
    - _Requirements: 3.1_

- [x] 10. Checkpoint - Verify all components integrate correctly
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Integration tests
  - [x] 11.1 Write integration tests for FilterChips
    - Test full FilterChips render on mobile (375px width): verify 3 scroll containers present
    - Test full FilterChips render on desktop (1024px width): verify flex-wrap layout, no scroll containers
    - Test ability search end-to-end: mock API, type query, verify dropdown with filtered results, select one, verify callback
    - Test filter interaction with PokedexScreen: tap type chip, verify `onFilterChange` called
    - Test file: `__tests__/integration/filterChips.integration.test.tsx`
    - _Requirements: 1.1, 1.2, 1.3, 4.2, 4.4, 5.5, 6.1, 6.3_

- [x] 12. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The existing `ActiveFilters` interface and `onFilterChange` callback remain unchanged — zero breaking changes to PokedexScreen
- TanStack Query is already in use (`@tanstack/react-query`) so no new dependencies for data fetching
- `fast-check` must be installed as a dev dependency for property-based tests
- Vitest is the existing test runner (configured in `vitest.config.ts`)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3", "1.4", "2.1", "3.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "3.3", "5.2", "6.1"] },
    { "id": 3, "tasks": ["5.3", "7.1", "9.1"] },
    { "id": 4, "tasks": ["7.2", "7.3", "8.1"] },
    { "id": 5, "tasks": ["8.2", "8.3"] },
    { "id": 6, "tasks": ["11.1"] }
  ]
}
```
