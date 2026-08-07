import type { VercelRequest, VercelResponse } from '@vercel/node';

const ALLOWED_METHODS = 'GET, POST, PUT, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Content-Type, Authorization';
const MAX_AGE = '86400'; // 24 hours

/**
 * CORS middleware: restricts origins to the registered app domain
 * (configured via ALLOWED_ORIGIN env var).
 * Handles preflight OPTIONS requests with appropriate CORS headers.
 */
export async function corsMiddleware(
  req: VercelRequest,
  res: VercelResponse,
  next: () => Promise<void>,
): Promise<void> {
  const allowedOrigin = process.env.ALLOWED_ORIGIN;
  const requestOrigin = req.headers.origin;

  // If the origin doesn't match the allowed origin, reject with 403
  if (!requestOrigin || requestOrigin !== allowedOrigin) {
    res.status(403).json({ error: 'Origin not allowed' });
    return;
  }

  // For preflight OPTIONS requests, respond with 204 and CORS headers
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
    res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
    res.setHeader('Access-Control-Max-Age', MAX_AGE);
    res.status(204).end();
    return;
  }

  // For regular requests from the allowed origin, set CORS headers and continue
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
  res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);

  await next();
}
