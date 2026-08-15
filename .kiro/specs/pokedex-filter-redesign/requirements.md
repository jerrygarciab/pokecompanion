# Requirements Document

## Introduction

Redesign the Pokédex filter chips component to improve discoverability and usability. The current implementation places all filter categories (Type, Generation, Ability) in a single horizontal ScrollView, requiring excessive swiping to reach later categories. The redesign separates filters into three independently scrollable rows, adds type-colored chip backgrounds, introduces an ability search autocomplete, and adapts layout responsively for mobile and desktop.

## Glossary

- **Filter_Component**: The React Native component (`FilterChips`) responsible for rendering filter chips and handling filter selection in the Pokédex screen.
- **Type_Row**: The horizontal row of filter chips representing the 18 Pokémon types.
- **Generation_Row**: The horizontal row of filter chips representing Pokémon generations 1 through 9.
- **Ability_Row**: The horizontal row of filter chips representing common competitive abilities plus an autocomplete search input for all abilities.
- **Ability_Search_Input**: A small text input with autocomplete functionality placed at the end of the Ability_Row, allowing users to search any of the 250+ Pokémon abilities.
- **Active_Filter**: A filter chip that is currently selected, indicating the Pokémon list should be filtered by that value.
- **Breakpoint**: The viewport width threshold (768px) that separates mobile layout from desktop layout, as defined in the `useBreakpoint` hook.
- **Type_Color**: The background tint color associated with each Pokémon type, as defined in the TYPE_COLORS palette (e.g., Fire = #EE8130, Water = #6390F0).
- **Chip**: An interactive UI element representing a single filter value that can be toggled on or off.

## Requirements

### Requirement 1: Multi-Row Filter Layout

**User Story:** As a Pokémon trainer using the Pokédex, I want type, generation, and ability filters displayed in separate rows, so that I can quickly access any filter category without excessive scrolling.

#### Acceptance Criteria

1. THE Filter_Component SHALL render three distinct rows stacked vertically: Type_Row, Generation_Row, and Ability_Row, in that order from top to bottom.
2. WHEN the viewport width is below 768px, THE Filter_Component SHALL render each row as an independently horizontally scrollable container.
3. WHEN the viewport width is at or above 768px, THE Filter_Component SHALL render chips within each row using a wrapping flex layout without horizontal scrolling.
4. THE Type_Row SHALL display all 18 Pokémon type chips.
5. THE Generation_Row SHALL display 9 generation chips labeled "Gen 1" through "Gen 9".
6. THE Ability_Row SHALL display the common competitive ability chips followed by the Ability_Search_Input.

### Requirement 2: Fixed Filter Visibility

**User Story:** As a Pokémon trainer, I want all three filter rows always visible above the Pokémon list, so that I can adjust filters at any time without scrolling back to the top.

#### Acceptance Criteria

1. THE Filter_Component SHALL remain positioned above the Pokémon list FlatList in the component tree and SHALL NOT be included as a child of any scrollable container that scrolls with the list content.
2. THE Filter_Component SHALL display all three rows simultaneously without any collapse, accordion, or auto-hide behavior.
3. WHEN the Pokémon list scrolls vertically, THE Filter_Component SHALL remain stationary in its fixed position above the list, continuing to be fully visible and interactive.

### Requirement 3: Type-Colored Chip Backgrounds

**User Story:** As a Pokémon trainer, I want each type chip to display a background color matching its Pokémon type, so that I can visually identify types faster.

#### Acceptance Criteria

1. THE Filter_Component SHALL apply a background color to each type chip using the corresponding Type_Color value from the TYPE_COLORS palette, where each of the 18 Pokémon types maps to exactly one color.
2. WHILE a type chip is in its default (unselected) state, THE Filter_Component SHALL render the chip with the Type_Color at 15% opacity as the background and the full Type_Color as the text color.
3. WHILE a type chip is in the Active_Filter state, THE Filter_Component SHALL render the chip with the full Type_Color as background and white (#FFFFFF) text.
4. THE Filter_Component SHALL ensure text on type chips meets a minimum contrast ratio of 4.5:1 against the chip background in both Active_Filter and unselected states per WCAG 2.1 Level AA.
5. IF the computed contrast ratio between the text color and chip background does not meet 4.5:1 for a given type chip state, THEN THE Filter_Component SHALL adjust the text color lightness until the minimum 4.5:1 ratio is achieved.

### Requirement 4: Ability Search Autocomplete

**User Story:** As a competitive Pokémon player, I want to search for any ability beyond the common presets, so that I can filter by less common abilities like Mold Breaker or Regenerator.

#### Acceptance Criteria

1. THE Ability_Row SHALL render an Ability_Search_Input element after the last common ability chip.
2. WHEN the user types at least 2 characters into the Ability_Search_Input, THE Filter_Component SHALL display a dropdown list of abilities whose names contain the typed text, filtered case-insensitively, debounced by 300ms after the last keystroke.
3. THE autocomplete dropdown SHALL display a maximum of 10 matching results at a time.
4. WHEN the user selects an ability from the dropdown, THE Filter_Component SHALL set that ability as the Active_Filter for the ability category, clear the search input text, and dismiss the dropdown.
5. WHEN an ability is selected via the Ability_Search_Input, THE Filter_Component SHALL invoke the onFilterChange callback with the selected ability value in the ability field.
6. IF no abilities match the typed text, THEN THE Filter_Component SHALL display a "No abilities found" message in the dropdown.
7. THE Ability_Search_Input SHALL have placeholder text reading "Search abilities...".
8. WHEN the user taps outside the dropdown or presses Escape, THE Filter_Component SHALL dismiss the dropdown without changing the Active_Filter.

### Requirement 5: Filter Selection Behavior

**User Story:** As a Pokémon trainer, I want consistent toggle behavior across all filter chips, so that I can intuitively select and deselect filters.

#### Acceptance Criteria

1. WHEN the user taps an unselected chip, THE Filter_Component SHALL set that chip's value as the Active_Filter for its category and visually indicate the chip as selected.
2. WHEN the user taps a chip that is already the Active_Filter, THE Filter_Component SHALL deselect it, set the category filter to null, and visually indicate the chip as unselected.
3. WHEN the user taps an unselected chip in a category that already has an Active_Filter, THE Filter_Component SHALL deselect the previously active chip and set the newly tapped chip as the Active_Filter for that category.
4. THE Filter_Component SHALL allow at most one Active_Filter per category (type, generation, ability) at any time.
5. WHEN a filter changes, THE Filter_Component SHALL invoke the onFilterChange callback with the updated ActiveFilters object containing the current Active_Filter value (or null) for each category: type, generation, and ability.
6. WHEN a filter changes, THE Filter_Component SHALL invoke the onFilterChange callback within the same user interaction cycle (synchronously before the next frame render).

### Requirement 6: Responsive Desktop Layout

**User Story:** As a Pokémon trainer using the web app on desktop, I want filter chips to wrap naturally into multiple lines, so that I can see all options without horizontal scrolling.

#### Acceptance Criteria

1. WHEN the viewport width is at or above the Breakpoint, THE Filter_Component SHALL render chips within each row using `flexWrap: 'wrap'` with a consistent gap of 8px between chips both horizontally and vertically, so chips flow onto additional lines as needed.
2. WHEN the viewport width is at or above the Breakpoint, THE Filter_Component SHALL NOT render horizontal scroll containers for any filter row, and all chips within each row SHALL be visible without user scrolling.
3. WHEN the viewport width is below the Breakpoint, THE Filter_Component SHALL render each row within a horizontal ScrollView enabling independent swipe navigation per row.
4. WHEN the viewport width is at or above the Breakpoint, THE Filter_Component SHALL NOT exceed a maximum combined height of 300px for all three filter rows including labels and spacing, ensuring the Pokémon list below remains visible without requiring the user to scroll past the filters.

### Requirement 7: Accessibility

**User Story:** As a user relying on assistive technology, I want the filter component to be fully accessible, so that I can navigate and operate filters with a screen reader.

#### Acceptance Criteria

1. THE Filter_Component SHALL assign the accessibility role "toolbar" to each filter row container and the accessibility role "button" to each filter chip within the row.
2. THE Filter_Component SHALL provide an accessibilityLabel for each chip following the format "Filter by {category}: {value}" (e.g., "Filter by type: Fire").
3. THE Filter_Component SHALL convey the selected state of each chip via accessibilityState with the `selected` property set to `true` when the chip is active and `false` when inactive.
4. THE Ability_Search_Input SHALL have an accessibilityLabel of "Search abilities" and the accessibility role "search".
5. WHEN the autocomplete dropdown is visible, THE Filter_Component SHALL announce the number of matching results to assistive technology via a live region update following the format "{count} suggestions available" within 500 milliseconds of the results rendering.
6. WHEN the user selects an autocomplete suggestion, THE Filter_Component SHALL move focus back to the Ability_Search_Input and announce the selected value to assistive technology.

### Requirement 8: Section Labels

**User Story:** As a Pokémon trainer, I want clear labels for each filter row, so that I understand what each group of chips represents.

#### Acceptance Criteria

1. THE Filter_Component SHALL display the text label "Type" left-aligned and inline at the start of the Type_Row, preceding all chip elements.
2. THE Filter_Component SHALL display the text label "Gen" left-aligned and inline at the start of the Generation_Row, preceding all chip elements.
3. THE Filter_Component SHALL display the text label "Ability" left-aligned and inline at the start of the Ability_Row, preceding all chip elements.
4. THE Filter_Component SHALL render each section label with a font size smaller than the chip text, a bold font weight, and a lower-contrast color relative to the chip text, such that the label is visually distinguishable from adjacent chip elements.
5. THE Filter_Component SHALL associate each section label with its corresponding row using an accessible group role, so that screen readers announce the label when the row receives focus.
