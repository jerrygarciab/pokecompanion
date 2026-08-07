import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getPokemon } from '../_lib/pokeapi';
import { corsMiddleware } from '../_middleware/cors';

/**
 * GET /api/pokemon/[id]
 *
 * Full Pokémon detail by ID.
 *
 * Path param:
 *   - id (number) — Pokémon national dex number (1–1025)
 *
 * Returns: PokemonData object
 *
 * Requirements: 2.4
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    // Parse and validate the ID path parameter
    const idParam = req.query.id as string;
    const id = parseInt(idParam, 10);

    if (Number.isNaN(id) || id < 1 || id > 1025) {
      res.status(400).json({ error: 'Invalid Pokémon ID. Must be a number between 1 and 1025.' });
      return;
    }

    try {
      const pokemon = await getPokemon(id);
      res.status(200).json(pokemon);
    } catch (error) {
      console.error(`[pokemon/${id}] Upstream error:`, error);
      res
        .status(503)
        .json({ error: 'Pokémon data is temporarily unavailable. Please try again later.' });
    }
  });
}
