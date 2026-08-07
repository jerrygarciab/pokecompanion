/**
 * Pure filter logic for Pokémon search and filtering.
 * Extracted from the Pokédex screen for testability.
 */

export interface PokemonType {
  name: string;
  slot: number;
}

export interface FilterablePokemon {
  id: number;
  name: string;
  types: PokemonType[];
  generation?: number;
  abilities?: string[];
}

export interface PokemonFilters {
  searchQuery: string;
  type: string | null;
  generation: string | null;
  ability: string | null;
}

/**
 * Filters a list of Pokémon by search query and active filters.
 *
 * Rules:
 * - Search query: case-insensitive substring match on Pokémon name
 * - Type filter: Pokémon must have a type matching the filter (case-insensitive)
 * - Generation filter: Pokémon generation must match the filter value
 * - Ability filter: Pokémon must have an ability matching the filter (case-insensitive)
 * - All active criteria are combined with AND logic
 * - No Pokémon matching all criteria is excluded
 *
 * @param pokemon - The dataset to filter
 * @param filters - The active search query and filters
 * @returns The filtered subset of Pokémon matching all criteria
 */
export function filterPokemon(
  pokemon: FilterablePokemon[],
  filters: PokemonFilters,
): FilterablePokemon[] {
  const { searchQuery, type, generation, ability } = filters;
  const normalizedQuery = searchQuery.toLowerCase();

  return pokemon.filter((p) => {
    // Search query: case-insensitive substring match on name
    if (normalizedQuery && !p.name.toLowerCase().includes(normalizedQuery)) {
      return false;
    }

    // Type filter: at least one type must match (case-insensitive)
    if (type) {
      const matchesType = p.types.some((t) => t.name.toLowerCase() === type.toLowerCase());
      if (!matchesType) return false;
    }

    // Generation filter: must match exactly
    if (generation) {
      if (p.generation == null || String(p.generation) !== generation) {
        return false;
      }
    }

    // Ability filter: at least one ability must match (case-insensitive)
    if (ability) {
      if (!p.abilities || !p.abilities.some((a) => a.toLowerCase() === ability.toLowerCase())) {
        return false;
      }
    }

    return true;
  });
}
