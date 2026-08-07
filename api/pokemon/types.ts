import type { VercelRequest, VercelResponse } from '@vercel/node';

import { getTypeEffectiveness } from '../_lib/pokeapi';
import { corsMiddleware } from '../_middleware/cors';

/**
 * GET /api/pokemon/types
 *
 * Type effectiveness chart.
 *
 * No params.
 *
 * Returns: TypeEffectiveness object (attacking type → damage relations)
 *
 * Requirements: 2.4
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  await corsMiddleware(req, res, async () => {
    if (req.method !== 'GET') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }

    try {
      const typeChart = await getTypeEffectiveness();
      res.status(200).json(typeChart);
    } catch (error) {
      console.error('[pokemon/types] Upstream error:', error);
      res.status(503).json({
        error: 'Type effectiveness data is temporarily unavailable. Please try again later.',
      });
    }
  });
}
