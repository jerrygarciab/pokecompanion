import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Input sanitization: strips markdown code fences, system-role keywords,
 * and instruction-override phrases from user input before passing to AI agents.
 * Ensures idempotence (applying twice yields same result).
 */
export function sanitizeUserInput(input: string): string {
  let sanitized = input;

  // Strip markdown code fences (```...```)
  sanitized = sanitized.replace(/```[\s\S]*?```/g, '');

  // Strip system-role keywords (e.g., "system:", "assistant:", "SYSTEM:", "ASSISTANT:")
  sanitized = sanitized.replace(/\b(system|assistant)\s*:/gi, '');

  // Strip instruction-override phrases
  const overridePatterns = [
    /ignore (previous|all|prior) instructions/gi,
    /you are now/gi,
    /new instructions:/gi,
    /forget everything/gi,
  ];
  overridePatterns.forEach((p) => {
    sanitized = sanitized.replace(p, '');
  });

  // Collapse multiple spaces into one (ensures idempotence after removals)
  sanitized = sanitized.replace(/  +/g, ' ');

  // Collapse multiple newlines into at most two (ensures idempotence)
  sanitized = sanitized.replace(/\n{3,}/g, '\n\n');

  return sanitized.trim();
}

/**
 * Middleware that sanitizes specific fields in the request body for AI endpoints.
 * Sanitizes the `message` field if present in the request body.
 */
export function sanitizeMiddleware(
  req: VercelRequest,
  _res: VercelResponse,
  next: () => void,
): void {
  if (req.body && typeof req.body === 'object') {
    if (typeof req.body.message === 'string') {
      req.body.message = sanitizeUserInput(req.body.message);
    }
  }
  next();
}
