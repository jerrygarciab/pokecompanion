import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { ZodSchema, ZodError } from 'zod';

/** Maximum allowed request body size in bytes (1MB). */
const MAX_BODY_SIZE = 1_048_576;

/**
 * Request type extended with validated body data.
 */
export interface ValidatedRequest extends VercelRequest {
  validatedBody: unknown;
}

/**
 * Formats a ZodError into a field-specific error details map.
 * Each key is a field path (dot-notation) and the value is an array of error messages.
 */
function formatZodErrors(error: ZodError): Record<string, string[]> {
  const details: Record<string, string[]> = {};

  for (const issue of error.issues) {
    const path = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!details[path]) {
      details[path] = [];
    }
    details[path].push(issue.message);
  }

  return details;
}

/**
 * Zod validation middleware factory.
 *
 * - Rejects requests with Content-Length > 1MB with 413 status.
 * - Validates req.body against the provided Zod schema.
 * - On success: attaches validated data to `req.validatedBody` and calls next.
 * - On failure: returns 400 with field-specific error details.
 */
export function validateMiddleware(schema: ZodSchema) {
  return async (
    req: VercelRequest,
    res: VercelResponse,
    next: () => Promise<void>,
  ): Promise<void> => {
    // Check Content-Length header for body size limit
    const contentLength = req.headers['content-length'];
    if (contentLength && parseInt(contentLength, 10) > MAX_BODY_SIZE) {
      res.status(413).json({
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds maximum size of 1MB',
      });
      return;
    }

    // Validate request body against the Zod schema
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const details = formatZodErrors(result.error);
      res.status(400).json({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Request body failed validation',
        details,
      });
      return;
    }

    // Attach validated data to the request for downstream handlers
    (req as ValidatedRequest).validatedBody = result.data;
    await next();
  };
}

/**
 * Higher-order function that wraps a route handler with Zod validation.
 * Rejects oversized or invalid requests before the handler executes.
 */
export function withValidation(schema: ZodSchema) {
  return (handler: (req: ValidatedRequest, res: VercelResponse) => Promise<void>) => {
    return async (req: VercelRequest, res: VercelResponse): Promise<void> => {
      // Check Content-Length header for body size limit
      const contentLength = req.headers['content-length'];
      if (contentLength && parseInt(contentLength, 10) > MAX_BODY_SIZE) {
        res.status(413).json({
          status: 413,
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request body exceeds maximum size of 1MB',
        });
        return;
      }

      // Validate request body against the Zod schema
      const result = schema.safeParse(req.body);

      if (!result.success) {
        const details = formatZodErrors(result.error);
        res.status(400).json({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Request body failed validation',
          details,
        });
        return;
      }

      // Attach validated data and call handler
      (req as ValidatedRequest).validatedBody = result.data;
      await handler(req as ValidatedRequest, res);
    };
  };
}
