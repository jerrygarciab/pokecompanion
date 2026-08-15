import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getAllAbilities } from '../_lib/pokeapi';
import { corsMiddleware } from '../_middleware/cors';

/**
 * GET /api/pokemon/abilities
 *
 * Returns Pokémon ability names, optionally filtered by query string.
 *
 * Query params:
 *   - q (string, optional) — case-insensitive substring filter
 *
 * Returns: { abilities: string[] }
 *
 * Requirements: 4.1, 4.2, 4.3, 4.6
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    try {
      const abilities = await getAllAbilities();
      const q = req.query.q as string | undefined;

      if (q) {
        const normalizedQuery = q.toLowerCase();
        const filtered = abilities.filter((name) =>
          name.toLowerCase().includes(normalizedQuery),
        );
        res.status(200).json({ abilities: filtered });
      } else {
        res.status(200).json({ abilities });
      }
    } catch (error) {
      console.error('[pokemon/abilities] Upstream error:', error);
      res.status(503).json({
        error: 'Ability data is temporarily unavailable. Please try again later.',
      });
    }
  });
}
