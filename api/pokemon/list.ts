import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getPokemonList } from '../_lib/pokeapi';
import { corsMiddleware } from '../_middleware/cors';

/**
 * GET /api/pokemon/list
 *
 * Paginated Pokémon list with optional filters.
 *
 * Query params:
 *   - limit (number, default 20, max 100)
 *   - offset (number, default 0)
 *   - type (string, optional) — filter by Pokémon type
 *   - generation (number, optional) — filter by generation
 *   - ability (string, optional) — filter by ability
 *
 * Returns: { items: PokemonListItem[], total: number }
 *
 * Requirements: 2.1, 2.2, 2.3
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    // Parse and validate query params
    const limitParam = parseInt(req.query.limit as string, 10);
    const offsetParam = parseInt(req.query.offset as string, 10);

    const limit = Number.isNaN(limitParam) ? 20 : Math.min(Math.max(limitParam, 1), 100);
    const offset = Number.isNaN(offsetParam) ? 0 : Math.max(offsetParam, 0);

    const type = req.query.type as string | undefined;
    const generationParam = req.query.generation as string | undefined;
    const ability = req.query.ability as string | undefined;

    let generation: number | undefined;
    if (generationParam) {
      generation = parseInt(generationParam, 10);
      if (Number.isNaN(generation) || generation < 1 || generation > 9) {
        res
          .status(400)
          .json({ error: 'Invalid generation parameter. Must be a number between 1 and 9.' });
        return;
      }
    }

    try {
      const result = await getPokemonList({ limit, offset, type, generation, ability });
      res.status(200).json(result);
    } catch (error) {
      console.error('[pokemon/list] Upstream error:', error);
      res
        .status(503)
        .json({ error: 'Pokémon data is temporarily unavailable. Please try again later.' });
    }
  });
}
