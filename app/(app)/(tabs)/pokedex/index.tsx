import { API_BASE } from '../../../../lib/apiConfig';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  Image,
  ActivityIndicator,
  Pressable,
  StyleSheet,
} from 'react-native';

import type { ActiveFilters } from '../../../../components/FilterChips';
import { FilterChips } from '../../../../components/FilterChips';
import { SearchBar } from '../../../../components/SearchBar';
import { TypeBadge } from '../../../../components/TypeBadge';
import { usePokedexContext } from '../../../../contexts/PokedexContext';
import { filterPokemon } from '../../../../lib/pokemonFilter';

// --- Types matching the API response ---

interface PokemonType {
  name: string;
  slot: number;
}

interface PokemonListItem {
  id: number;
  name: string;
  sprite: string;
  types: PokemonType[];
}

interface PokemonListResult {
  items: PokemonListItem[];
  total: number;
}

// --- API fetch functions ---


async function fetchPokemonList(params: {
  limit: number;
  offset: number;
  type?: string | null;
  generation?: string | null;
  ability?: string | null;
}): Promise<PokemonListResult> {
  const searchParams = new URLSearchParams();
  searchParams.set('limit', String(params.limit));
  searchParams.set('offset', String(params.offset));
  if (params.type) searchParams.set('type', params.type);
  if (params.generation) searchParams.set('generation', params.generation);
  if (params.ability) searchParams.set('ability', params.ability);

  const response = await fetch(`${API_BASE}/api/pokemon/list?${searchParams.toString()}`);
  if (!response.ok) {
    throw new Error('Failed to fetch Pokémon list');
  }
  return response.json();
}

async function fetchPokemonSearch(query: string): Promise<PokemonListItem[]> {
  const response = await fetch(`${API_BASE}/api/pokemon/search?q=${encodeURIComponent(query)}`);
  if (!response.ok) {
    throw new Error('Failed to search Pokémon');
  }
  return response.json();
}

// --- Constants ---

const PAGE_SIZE = 50;

// --- Component ---

export default function PokedexScreen() {
  const router = useRouter();
  const { selectedPokemonId, setSelectedPokemonId, isDesktop } = usePokedexContext();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilters, setActiveFilters] = useState<ActiveFilters>({
    type: null,
    generation: null,
    ability: null,
  });

  const hasActiveFilters = useMemo(
    () => !!(activeFilters.type || activeFilters.generation || activeFilters.ability),
    [activeFilters],
  );

  const isSearchMode = searchQuery.length > 0;

  // Fetch list data with filters (used when not searching by name)
  const listQuery = useQuery<PokemonListResult>({
    queryKey: ['pokemon-list', activeFilters.type, activeFilters.generation, activeFilters.ability],
    queryFn: () =>
      fetchPokemonList({
        limit: PAGE_SIZE,
        offset: 0,
        type: activeFilters.type,
        generation: activeFilters.generation,
        ability: activeFilters.ability,
      }),
    enabled: !isSearchMode,
  });

  // Fetch search results (used when user types a search query)
  const searchQueryResult = useQuery<PokemonListItem[]>({
    queryKey: ['pokemon-search', searchQuery],
    queryFn: () => fetchPokemonSearch(searchQuery),
    enabled: isSearchMode,
  });

  // Combine into unified data source
  const data = useMemo<PokemonListItem[]>(() => {
    if (isSearchMode) {
      const searchResults = searchQueryResult.data ?? [];
      // If filters are also active, apply them client-side on search results
      if (!hasActiveFilters) return searchResults;
      return filterPokemon(searchResults, {
        searchQuery: '',
        type: activeFilters.type,
        generation: activeFilters.generation,
        ability: activeFilters.ability,
      });
    }
    return listQuery.data?.items ?? [];
  }, [isSearchMode, searchQueryResult.data, listQuery.data, activeFilters, hasActiveFilters]);

  const isLoading = isSearchMode ? searchQueryResult.isLoading : listQuery.isLoading;
  const isError = isSearchMode ? searchQueryResult.isError : listQuery.isError;
  const refetch = isSearchMode ? searchQueryResult.refetch : listQuery.refetch;

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query);
  }, []);

  const handleFilterChange = useCallback((filters: ActiveFilters) => {
    setActiveFilters(filters);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchQuery('');
    setActiveFilters({ type: null, generation: null, ability: null });
  }, []);

  const handlePokemonSelect = useCallback(
    (id: number) => {
      if (isDesktop) {
        // Desktop: update selected ID in context to show in detail panel
        setSelectedPokemonId(String(id));
      } else {
        // Mobile: navigate to detail screen
        router.push(`/pokedex/${id}`);
      }
    },
    [isDesktop, setSelectedPokemonId, router],
  );

  const renderItem = useCallback(
    ({ item }: { item: PokemonListItem }) => {
      const isSelected = isDesktop && selectedPokemonId === String(item.id);
      return (
        <Pressable
          onPress={() => handlePokemonSelect(item.id)}
          style={[styles.listItem, isSelected && styles.listItemSelected]}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${item.types.map((t) => t.name).join(' and ')} type`}
          accessibilityState={{ selected: isSelected }}
        >
          <Image
            source={{ uri: item.sprite }}
            style={styles.sprite}
            accessibilityLabel={`${item.name} sprite`}
          />
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>
              {item.name.charAt(0).toUpperCase() + item.name.slice(1)}
            </Text>
            <View style={styles.typeBadges}>
              {item.types.map((t) => (
                <TypeBadge key={t.name} type={t.name} />
              ))}
            </View>
          </View>
          <Text style={styles.itemId}>#{String(item.id).padStart(3, '0')}</Text>
        </Pressable>
      );
    },
    [handlePokemonSelect, isDesktop, selectedPokemonId],
  );

  const keyExtractor = useCallback((item: PokemonListItem) => String(item.id), []);

  // --- Render states ---

  const renderEmpty = () => {
    if (isLoading) return null;
    return (
      <View style={styles.emptyContainer} accessibilityRole="text">
        <Text style={styles.emptyText}>No results found.</Text>
        <Text style={styles.emptySubtext}>Try clearing your filters.</Text>
        <Pressable
          onPress={handleClearFilters}
          style={styles.clearFiltersButton}
          accessibilityRole="button"
          accessibilityLabel="Clear all filters"
        >
          <Text style={styles.clearFiltersText}>Clear Filters</Text>
        </Pressable>
      </View>
    );
  };

  if (isError) {
    return (
      <View style={styles.container}>
        <SearchBar onSearch={handleSearch} />
        <FilterChips activeFilters={activeFilters} onFilterChange={handleFilterChange} />
        <View style={styles.errorContainer} accessibilityRole="alert">
          <Text style={styles.errorText}>Failed to load Pokémon data.</Text>
          <Pressable
            onPress={() => refetch()}
            style={styles.retryButton}
            accessibilityRole="button"
            accessibilityLabel="Retry loading Pokémon data"
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SearchBar onSearch={handleSearch} />
      <FilterChips activeFilters={activeFilters} onFilterChange={handleFilterChange} />
      {isLoading ? (
        <View
          style={styles.loadingContainer}
          accessibilityRole="progressbar"
          accessibilityLabel="Loading Pokémon"
        >
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading Pokémon...</Text>
        </View>
      ) : (
        <FlatList
          data={data}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListEmptyComponent={renderEmpty}
          windowSize={5}
          initialNumToRender={15}
          maxToRenderPerBatch={10}
          removeClippedSubviews={true}
          contentContainerStyle={data.length === 0 ? styles.emptyList : undefined}
          accessibilityRole="list"
          accessibilityLabel="Pokémon list"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    padding: 24,
  },
  errorText: {
    fontSize: 16,
    color: '#DC2626',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 32,
    gap: 8,
  },
  emptyText: {
    fontSize: 16,
    color: '#444',
    fontWeight: '500',
  },
  emptySubtext: {
    fontSize: 14,
    color: '#888',
  },
  clearFiltersButton: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#f0f0f0',
  },
  clearFiltersText: {
    fontSize: 13,
    color: '#3B82F6',
    fontWeight: '500',
  },
  emptyList: {
    flexGrow: 1,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  listItemSelected: {
    backgroundColor: '#EBF5FF',
    borderLeftWidth: 3,
    borderLeftColor: '#3B82F6',
  },
  sprite: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: '#f9f9f9',
  },
  itemInfo: {
    flex: 1,
    marginLeft: 12,
    gap: 4,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#222',
  },
  typeBadges: {
    flexDirection: 'row',
    gap: 4,
  },
  itemId: {
    fontSize: 13,
    color: '#aaa',
    fontWeight: '500',
  },
});
