/**
 * PokeAPI data layer with server-side caching.
 * Fetches Pokémon data (stats, moves, abilities, types, evolutions) from PokeAPI REST.
 * Implements 24-hour TTL in-memory cache.
 * Serves stale cache on API error; returns error only when no cache exists.
 *
 * Requirements: 3.1, 3.2, 3.5, 3.6
 */

// --- Types ---

export interface PokemonStat {
  name: string;
  baseStat: number;
}

export interface PokemonMove {
  name: string;
  learnMethod: string;
  levelLearnedAt: number;
}

export interface PokemonAbility {
  name: string;
  isHidden: boolean;
}

export interface PokemonType {
  name: string;
  slot: number;
}

export interface PokemonData {
  id: number;
  name: string;
  sprite: string;
  types: PokemonType[];
  stats: PokemonStat[];
  moves: PokemonMove[];
  abilities: PokemonAbility[];
  height: number;
  weight: number;
}

export interface PokemonListItem {
  id: number;
  name: string;
  sprite: string;
  types: PokemonType[];
}

export interface PokemonListOptions {
  limit?: number;
  offset?: number;
  type?: string;
  generation?: number;
  ability?: string;
}

export interface PokemonListResult {
  items: PokemonListItem[];
  total: number;
}

export interface EvolutionStage {
  id: number;
  name: string;
  trigger: string | null;
  minLevel: number | null;
}

export interface TypeEffectiveness {
  [attackingType: string]: {
    doubleDamageTo: string[];
    halfDamageTo: string[];
    noDamageTo: string[];
  };
}

// --- Cache infrastructure ---

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const cache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function getCached<T>(key: string): { data: T; isStale: boolean } | null {
  const entry = cache.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  const age = Date.now() - entry.timestamp;
  return { data: entry.data, isStale: age > CACHE_TTL_MS };
}

function setCache<T>(key: string, data: T): void {
  cache.set(key, { data, timestamp: Date.now() });
}

/** Clear all cache entries. Exported for testing. */
export function clearCache(): void {
  cache.clear();
}

// --- Fetch helpers ---

const POKEAPI_BASE = 'https://pokeapi.co/api/v2';

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`PokeAPI request failed: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

/**
 * Generic cache-aware fetch. Implements:
 * - Cache hit within 24h → return cached data
 * - Cache miss or expired → fetch from API, cache result
 * - API error + stale cache exists → serve stale (log warning)
 * - API error + no cache → throw error
 */
async function cachedFetch<T>(cacheKey: string, fetcher: () => Promise<T>): Promise<T> {
  const cached = getCached<T>(cacheKey);

  // Fresh cache hit → return immediately
  if (cached && !cached.isStale) {
    return cached.data;
  }

  // Attempt fresh fetch
  try {
    const data = await fetcher();
    setCache(cacheKey, data);
    return data;
  } catch (error) {
    // API error + stale cache → serve stale
    if (cached) {
      console.warn(
        `[pokeapi] Serving stale cache for "${cacheKey}": ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return cached.data;
    }
    // No cache at all → propagate error
    throw error;
  }
}

// --- PokeAPI response types (raw) ---

interface RawPokemonResponse {
  id: number;
  name: string;
  sprites: {
    front_default: string | null;
    other?: { 'official-artwork'?: { front_default?: string } };
  };
  types: Array<{ slot: number; type: { name: string } }>;
  stats: Array<{ base_stat: number; stat: { name: string } }>;
  moves: Array<{
    move: { name: string };
    version_group_details: Array<{
      move_learn_method: { name: string };
      level_learned_at: number;
    }>;
  }>;
  abilities: Array<{ ability: { name: string }; is_hidden: boolean }>;
  height: number;
  weight: number;
}

interface RawPokemonListResponse {
  count: number;
  results: Array<{ name: string; url: string }>;
}

interface RawTypeResponse {
  name: string;
  damage_relations: {
    double_damage_to: Array<{ name: string }>;
    half_damage_to: Array<{ name: string }>;
    no_damage_to: Array<{ name: string }>;
  };
}

interface RawEvolutionChainResponse {
  chain: RawChainLink;
}

interface RawChainLink {
  species: { name: string; url: string };
  evolution_details: Array<{
    trigger: { name: string };
    min_level: number | null;
  }>;
  evolves_to: RawChainLink[];
}

interface RawPokemonSpeciesResponse {
  evolution_chain: { url: string };
}

interface RawGenerationResponse {
  pokemon_species: Array<{ name: string; url: string }>;
}

interface RawAbilityListResponse {
  count: number;
  results: Array<{ name: string; url: string }>;
}

interface RawTypeDetailResponse {
  pokemon: Array<{ pokemon: { name: string; url: string } }>;
}

// --- Transform helpers ---

function transformPokemon(raw: RawPokemonResponse): PokemonData {
  const sprite =
    raw.sprites.other?.['official-artwork']?.front_default || raw.sprites.front_default || '';

  return {
    id: raw.id,
    name: raw.name,
    sprite,
    types: raw.types.map((t) => ({ name: t.type.name, slot: t.slot })),
    stats: raw.stats.map((s) => ({ name: s.stat.name, baseStat: s.base_stat })),
    moves: raw.moves.map((m) => {
      const detail = m.version_group_details[m.version_group_details.length - 1];
      return {
        name: m.move.name,
        learnMethod: detail?.move_learn_method?.name ?? 'unknown',
        levelLearnedAt: detail?.level_learned_at ?? 0,
      };
    }),
    abilities: raw.abilities.map((a) => ({
      name: a.ability.name,
      isHidden: a.is_hidden,
    })),
    height: raw.height,
    weight: raw.weight,
  };
}

function extractIdFromUrl(url: string): number {
  const parts = url.replace(/\/$/, '').split('/');
  return parseInt(parts[parts.length - 1], 10);
}

function flattenChain(link: RawChainLink): EvolutionStage[] {
  const stages: EvolutionStage[] = [];

  const traverse = (node: RawChainLink) => {
    const detail = node.evolution_details[0];
    stages.push({
      id: extractIdFromUrl(node.species.url),
      name: node.species.name,
      trigger: detail?.trigger?.name ?? null,
      minLevel: detail?.min_level ?? null,
    });
    for (const child of node.evolves_to) {
      traverse(child);
    }
  };

  traverse(link);
  return stages;
}

// --- Public API ---

/**
 * Fetch full Pokémon detail by ID (stats, moves, abilities, types).
 */
export async function getPokemon(id: number): Promise<PokemonData> {
  const cacheKey = `pokemon:${id}`;
  return cachedFetch(cacheKey, async () => {
    const raw = await fetchJson<RawPokemonResponse>(`${POKEAPI_BASE}/pokemon/${id}`);
    return transformPokemon(raw);
  });
}

/**
 * Fetch a paginated list of Pokémon, optionally filtered by type, generation, or ability.
 */
export async function getPokemonList(options: PokemonListOptions = {}): Promise<PokemonListResult> {
  const { limit = 20, offset = 0, type, generation, ability } = options;

  // If filtering by type, use type endpoint
  if (type) {
    const cacheKey = `pokemon-list:type:${type}`;
    const allOfType = await cachedFetch(cacheKey, async () => {
      const raw = await fetchJson<RawTypeDetailResponse>(`${POKEAPI_BASE}/type/${type}`);
      return raw.pokemon.map((p) => ({
        id: extractIdFromUrl(p.pokemon.url),
        name: p.pokemon.name,
      }));
    });

    const filtered = allOfType.filter((p) => p.id <= 1025); // Limit to mainline Pokémon
    const page = filtered.slice(offset, offset + limit);
    const items = await Promise.all(page.map((p) => getListItem(p.id)));
    return { items, total: filtered.length };
  }

  // If filtering by generation, use generation endpoint
  if (generation) {
    const cacheKey = `pokemon-list:gen:${generation}`;
    const allOfGen = await cachedFetch(cacheKey, async () => {
      const raw = await fetchJson<RawGenerationResponse>(
        `${POKEAPI_BASE}/generation/${generation}`,
      );
      return raw.pokemon_species.map((s) => ({
        id: extractIdFromUrl(s.url),
        name: s.name,
      }));
    });

    const page = allOfGen.slice(offset, offset + limit);
    const items = await Promise.all(page.map((p) => getListItem(p.id)));
    return { items, total: allOfGen.length };
  }

  // Default: paginated list from main endpoint
  const cacheKey = `pokemon-list:${limit}:${offset}`;
  return cachedFetch(cacheKey, async () => {
    const raw = await fetchJson<RawPokemonListResponse>(
      `${POKEAPI_BASE}/pokemon?limit=${limit}&offset=${offset}`,
    );
    const items = await Promise.all(
      raw.results.map(async (r) => {
        const id = extractIdFromUrl(r.url);
        return getListItem(id);
      }),
    );
    return { items, total: raw.count };
  });
}

/**
 * Get minimal Pokémon data for list display.
 */
async function getListItem(id: number): Promise<PokemonListItem> {
  const cacheKey = `pokemon-list-item:${id}`;
  return cachedFetch(cacheKey, async () => {
    const raw = await fetchJson<RawPokemonResponse>(`${POKEAPI_BASE}/pokemon/${id}`);
    const sprite =
      raw.sprites.other?.['official-artwork']?.front_default || raw.sprites.front_default || '';
    return {
      id: raw.id,
      name: raw.name,
      sprite,
      types: raw.types.map((t) => ({ name: t.type.name, slot: t.slot })),
    };
  });
}

/**
 * Search Pokémon by name (prefix match). Uses the full list and filters client-side.
 */
export async function searchPokemon(query: string): Promise<PokemonListItem[]> {
  const cacheKey = 'pokemon-names-all';
  const allPokemon = await cachedFetch(cacheKey, async () => {
    const raw = await fetchJson<RawPokemonListResponse>(
      `${POKEAPI_BASE}/pokemon?limit=1025&offset=0`,
    );
    return raw.results.map((r) => ({
      id: extractIdFromUrl(r.url),
      name: r.name,
    }));
  });

  const normalizedQuery = query.toLowerCase().trim();
  if (!normalizedQuery) return [];

  const matches = allPokemon.filter((p) => p.name.toLowerCase().includes(normalizedQuery));

  // Return first 20 matches with full list-item data
  const limited = matches.slice(0, 20);
  return Promise.all(limited.map((p) => getListItem(p.id)));
}

/**
 * Get the full type effectiveness chart.
 */
export async function getTypeEffectiveness(): Promise<TypeEffectiveness> {
  const cacheKey = 'type-effectiveness';
  return cachedFetch(cacheKey, async () => {
    const typeNames = [
      'normal',
      'fire',
      'water',
      'electric',
      'grass',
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
    ];

    const results: TypeEffectiveness = {};

    await Promise.all(
      typeNames.map(async (typeName) => {
        const raw = await fetchJson<RawTypeResponse>(`${POKEAPI_BASE}/type/${typeName}`);
        results[typeName] = {
          doubleDamageTo: raw.damage_relations.double_damage_to.map((t) => t.name),
          halfDamageTo: raw.damage_relations.half_damage_to.map((t) => t.name),
          noDamageTo: raw.damage_relations.no_damage_to.map((t) => t.name),
        };
      }),
    );

    return results;
  });
}

/**
 * Get the evolution chain for a Pokémon by its ID.
 */
export async function getEvolutionChain(pokemonId: number): Promise<EvolutionStage[]> {
  const cacheKey = `evolution:${pokemonId}`;
  return cachedFetch(cacheKey, async () => {
    // First get species to find evolution chain URL
    const species = await fetchJson<RawPokemonSpeciesResponse>(
      `${POKEAPI_BASE}/pokemon-species/${pokemonId}`,
    );
    // Then fetch the evolution chain
    const chain = await fetchJson<RawEvolutionChainResponse>(species.evolution_chain.url);
    return flattenChain(chain.chain);
  });
}

/**
 * Fetches the complete list of Pokémon ability name slugs from PokeAPI.
 *
 * @returns Array of ability name slugs (e.g., ["adaptability", "aftermath", ...])
 *
 * @example
 * ```typescript
 * const abilities = await getAllAbilities();
 * // abilities: ["adaptability", "aftermath", "air-lock", ...]
 * ```
 */
export async function getAllAbilities(): Promise<string[]> {
  const cacheKey = 'abilities-all';
  return cachedFetch(cacheKey, async () => {
    const raw = await fetchJson<RawAbilityListResponse>(
      `${POKEAPI_BASE}/ability?limit=400`,
    );
    return raw.results.map((r) => r.name);
  });
}
