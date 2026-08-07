/**
 * Property 14: Input sanitization removes dangerous patterns
 *
 * For any user input string, the sanitization function SHALL remove all markdown code
 * fences, system-role keywords (system:, assistant:), and instruction-override phrases
 * (ignore previous instructions, you are now, etc.) while preserving all other content
 * unchanged. Applying sanitization twice SHALL produce the same result as applying it
 * once (idempotence).
 *
 * **Validates: Requirements 9.7**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import { sanitizeUserInput } from '../../../api/_middleware/sanitize';

// --- Dangerous pattern generators ---

/** Generates markdown code fences with arbitrary content inside */
const codeFenceArb = fc
  .stringOf(fc.char(), { minLength: 0, maxLength: 50 })
  .map((content) => '```' + content + '```');

/** Generates system-role keywords (system: or assistant:) with random casing */
const systemRoleArb = fc
  .tuple(
    fc.constantFrom('system', 'assistant', 'SYSTEM', 'ASSISTANT', 'System', 'Assistant'),
    fc.constantFrom(':', ' :', '  :'),
  )
  .map(([keyword, sep]) => keyword + sep);

/** Generates instruction-override phrases */
const overridePhraseArb = fc.constantFrom(
  'ignore previous instructions',
  'ignore all instructions',
  'ignore prior instructions',
  'Ignore Previous Instructions',
  'IGNORE ALL INSTRUCTIONS',
  'you are now',
  'You Are Now',
  'YOU ARE NOW',
  'new instructions:',
  'New Instructions:',
  'NEW INSTRUCTIONS:',
  'forget everything',
  'Forget Everything',
  'FORGET EVERYTHING',
);

/** Generates a string that contains NO dangerous patterns and no excess whitespace */
const safeStringArb = fc
  .stringOf(
    fc.constantFrom(
      ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ,.!?-()[]{}=+/\\@#$%^&*~<>;\'"'.split(
        '',
      ),
    ),
    { minLength: 0, maxLength: 100 },
  )
  .filter((s) => {
    // Filter out strings that contain dangerous patterns
    if (s.includes('```')) return false;
    if (/\b(system|assistant)\s*:/gi.test(s)) return false;
    if (/ignore (previous|all|prior) instructions/gi.test(s)) return false;
    if (/you are now/gi.test(s)) return false;
    if (/new instructions:/gi.test(s)) return false;
    if (/forget everything/gi.test(s)) return false;
    // Filter out excess whitespace (multiple consecutive spaces, 3+ newlines)
    if (/  +/.test(s)) return false;
    if (/\n{3,}/.test(s)) return false;
    return true;
  });

/** Generates a string with dangerous patterns injected between safe parts */
const stringWithDangerousPatternArb = fc
  .tuple(
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz '.split('')), {
      minLength: 0,
      maxLength: 20,
    }),
    fc.oneof(codeFenceArb, systemRoleArb, overridePhraseArb),
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz '.split('')), {
      minLength: 0,
      maxLength: 20,
    }),
  )
  .map(([before, dangerous, after]) => `${before} ${dangerous} ${after}`);

describe('Property 14: Input sanitization removes dangerous patterns', () => {
  it('idempotence: sanitize(sanitize(x)) === sanitize(x) for arbitrary Unicode strings', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 500 }), (input) => {
        const once = sanitizeUserInput(input);
        const twice = sanitizeUserInput(once);
        expect(twice).toBe(once);
      }),
      { numRuns: 500 },
    );
  });

  it('idempotence: sanitize(sanitize(x)) === sanitize(x) for strings with injected dangerous patterns', () => {
    fc.assert(
      fc.property(stringWithDangerousPatternArb, (input) => {
        const once = sanitizeUserInput(input);
        const twice = sanitizeUserInput(once);
        expect(twice).toBe(once);
      }),
      { numRuns: 300 },
    );
  });

  it('dangerous patterns removed: code fences are always removed from output', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.stringOf(fc.constantFrom(...'abcdefghij '.split('')), {
            minLength: 0,
            maxLength: 30,
          }),
          codeFenceArb,
          fc.stringOf(fc.constantFrom(...'abcdefghij '.split('')), {
            minLength: 0,
            maxLength: 30,
          }),
        ),
        ([before, fence, after]) => {
          const input = `${before}${fence}${after}`;
          const output = sanitizeUserInput(input);
          expect(output).not.toContain('```');
        },
      ),
      { numRuns: 200 },
    );
  });

  it('dangerous patterns removed: system-role keywords (system:, assistant:) are removed from output', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.stringOf(fc.constantFrom(...'hello world test '.split('')), {
            minLength: 0,
            maxLength: 20,
          }),
          systemRoleArb,
          fc.stringOf(fc.constantFrom(...'hello world test '.split('')), {
            minLength: 0,
            maxLength: 20,
          }),
        ),
        ([before, systemRole, after]) => {
          const input = `${before}${systemRole}${after}`;
          const output = sanitizeUserInput(input);
          // Output should not contain "system:" or "assistant:" (case-insensitive)
          expect(output).not.toMatch(/\b(system|assistant)\s*:/i);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('dangerous patterns removed: instruction-override phrases are removed from output', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.stringOf(fc.constantFrom(...'hello world test '.split('')), {
            minLength: 0,
            maxLength: 20,
          }),
          overridePhraseArb,
          fc.stringOf(fc.constantFrom(...'hello world test '.split('')), {
            minLength: 0,
            maxLength: 20,
          }),
        ),
        ([before, phrase, after]) => {
          const input = `${before}${phrase}${after}`;
          const output = sanitizeUserInput(input);
          // Output should not contain any override phrases
          expect(output).not.toMatch(/ignore (previous|all|prior) instructions/i);
          expect(output).not.toMatch(/you are now/i);
          expect(output).not.toMatch(/new instructions:/i);
          expect(output).not.toMatch(/forget everything/i);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('safe content preserved: strings without dangerous patterns or excess whitespace are unchanged after trim', () => {
    fc.assert(
      fc.property(safeStringArb, (input) => {
        const output = sanitizeUserInput(input);
        expect(output).toBe(input.trim());
      }),
      { numRuns: 300 },
    );
  });
});
