import type { VercelRequest, VercelResponse } from '@vercel/node';

import { searchPokemon } from '../_lib/pokeapi';
import { corsMiddleware } from '../_middleware/cors';

/**
 * GET /api/pokemon/search
 *
 * Search Pokémon by name/type/ability.
 *
 * Query param:
 *   - q (string) — search string (at least 1 character)
 *
 * Returns: PokemonListItem[]
 *
 * Requirements: 2.2, 2.3
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    const query = req.query.q as string | undefined;

    if (!query || query.trim().length === 0) {
      res
        .status(400)
        .json({ error: 'Query parameter "q" is required and must be at least 1 character.' });
      return;
    }

    try {
      const results = await searchPokemon(query.trim());
      res.status(200).json(results);
    } catch (error) {
      console.error('[pokemon/search] Upstream error:', error);
      res
        .status(503)
        .json({ error: 'Pokémon data is temporarily unavailable. Please try again later.' });
    }
  });
}
