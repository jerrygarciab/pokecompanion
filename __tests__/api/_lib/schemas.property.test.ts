/**
 * Property 3: Credential validation identifies specific rule violations
 *
 * For any input string pair (email, password), the validation function SHALL return
 * errors identifying exactly which rules are violated: email format (if not valid email
 * or exceeds 254 chars), password length (if not 8-128 chars), missing uppercase,
 * missing lowercase, or missing digit. Valid inputs SHALL pass with no errors.
 *
 * **Validates: Requirements 1.8**
 */
import fc from 'fast-check';
import { describe, it, expect } from 'vitest';

import { signInSchema } from '../../../api/_lib/schemas';

// --- Custom Generators ---

/**
 * Generates a valid email that Zod's .email() will accept.
 * Zod uses a strict regex; we build emails from safe characters.
 */
const validEmailArb = fc
  .tuple(
    // local part: alphanumeric + dots, 1-60 chars
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
      minLength: 1,
      maxLength: 60,
    }),
    // domain: simple alphanumeric, 1-30 chars
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
      minLength: 1,
      maxLength: 30,
    }),
    // TLD: 2-6 lowercase
    fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
      minLength: 2,
      maxLength: 6,
    }),
  )
  .map(([local, domain, tld]) => `${local}@${domain}.${tld}`)
  .filter((e) => e.length <= 254);

/**
 * Generates a valid password: 8-128 chars, contains at least one uppercase,
 * one lowercase, and one digit. Uses only printable ASCII (no control chars).
 */
const validPasswordArb = fc
  .tuple(
    fc.constantFrom('A', 'B', 'C', 'X', 'Y', 'Z'),
    fc.constantFrom('a', 'b', 'c', 'x', 'y', 'z'),
    fc.constantFrom('0', '1', '2', '7', '8', '9'),
    fc.stringOf(
      fc.constantFrom(
        ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*'.split(''),
      ),
      { minLength: 5, maxLength: 125 },
    ),
  )
  .map(([upper, lower, digit, rest]) => upper + lower + digit + rest)
  .filter((p) => p.length >= 8 && p.length <= 128);

/** Printable ASCII characters for arbitrary string generation */
const printableAsciiChar = fc.integer({ min: 32, max: 126 }).map((n) => String.fromCharCode(n));

/** Arbitrary string with printable ASCII only */
const printableStringArb = (min: number, max: number) =>
  fc.stringOf(printableAsciiChar, { minLength: min, maxLength: max });

// --- Helper: determine if Zod's email validator accepts a string ---
// We use the schema itself as the oracle for email validity since Zod's
// email regex is an implementation detail.
const zodEmailSchema = signInSchema.shape.email;

function isValidEmailForZod(email: string): boolean {
  return zodEmailSchema.safeParse(email).success;
}

// --- Helper: classify password violations ---
function getPasswordViolations(password: string): string[] {
  const violations: string[] = [];
  if (password.length < 8 || password.length > 128) violations.push('password_length');
  if (!/[A-Z]/.test(password)) violations.push('password_uppercase');
  if (!/[a-z]/.test(password)) violations.push('password_lowercase');
  if (!/\d/.test(password)) violations.push('password_digit');
  return violations;
}

function getActualPasswordViolations(result: {
  success: false;
  error: {
    issues: Array<{
      path: (string | number)[];
      code: string;
      message: string;
      validation?: string;
    }>;
  };
}): string[] {
  const violations: string[] = [];
  for (const issue of result.error.issues) {
    if (issue.path[0] !== 'password') continue;
    if (issue.code === 'too_small' || issue.code === 'too_big') {
      if (!violations.includes('password_length')) violations.push('password_length');
    } else if (issue.code === 'invalid_string') {
      if (issue.message === 'Must contain uppercase') violations.push('password_uppercase');
      else if (issue.message === 'Must contain lowercase') violations.push('password_lowercase');
      else if (issue.message === 'Must contain digit') violations.push('password_digit');
    }
  }
  return violations;
}

describe('Property 3: Credential validation identifies specific rule violations', () => {
  it('valid credentials always pass with no errors', () => {
    fc.assert(
      fc.property(validEmailArb, validPasswordArb, (email, password) => {
        const result = signInSchema.safeParse({ email, password });
        expect(result.success).toBe(true);
      }),
      { numRuns: 200 },
    );
  });

  it('invalid email is always rejected with email error', () => {
    fc.assert(
      fc.property(
        // Generate strings that are NOT valid emails for Zod
        printableStringArb(0, 100).filter((s) => !isValidEmailForZod(s)),
        validPasswordArb,
        (email, password) => {
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(false);
          if (!result.success) {
            const emailIssues = result.error.issues.filter((i) => i.path[0] === 'email');
            expect(emailIssues.length).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 200 },
    );
  });

  it('password missing uppercase is rejected with correct violation', () => {
    fc.assert(
      fc.property(
        validEmailArb,
        // Password with no uppercase (only lowercase + digits, 8-128 chars)
        fc
          .stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
            minLength: 8,
            maxLength: 50,
          })
          .filter((p) => /[a-z]/.test(p) && /\d/.test(p) && !/[A-Z]/.test(p)),
        (email, password) => {
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(false);
          if (!result.success) {
            const messages = result.error.issues.map((i) => i.message);
            expect(messages).toContain('Must contain uppercase');
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('password missing lowercase is rejected with correct violation', () => {
    fc.assert(
      fc.property(
        validEmailArb,
        // Password with no lowercase (only uppercase + digits, 8-128 chars)
        fc
          .stringOf(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('')), {
            minLength: 8,
            maxLength: 50,
          })
          .filter((p) => /[A-Z]/.test(p) && /\d/.test(p) && !/[a-z]/.test(p)),
        (email, password) => {
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(false);
          if (!result.success) {
            const messages = result.error.issues.map((i) => i.message);
            expect(messages).toContain('Must contain lowercase');
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('password missing digit is rejected with correct violation', () => {
    fc.assert(
      fc.property(
        validEmailArb,
        // Password with no digit (only letters, 8-128 chars)
        fc
          .stringOf(
            fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')),
            {
              minLength: 8,
              maxLength: 50,
            },
          )
          .filter((p) => /[A-Z]/.test(p) && /[a-z]/.test(p) && !/\d/.test(p)),
        (email, password) => {
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(false);
          if (!result.success) {
            const messages = result.error.issues.map((i) => i.message);
            expect(messages).toContain('Must contain digit');
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('password too short is rejected', () => {
    fc.assert(
      fc.property(validEmailArb, printableStringArb(1, 7), (email, password) => {
        const result = signInSchema.safeParse({ email, password });
        expect(result.success).toBe(false);
        if (!result.success) {
          const passwordIssues = result.error.issues.filter((i) => i.path[0] === 'password');
          expect(passwordIssues.length).toBeGreaterThan(0);
          // Should have a too_small error
          const tooSmall = passwordIssues.some((i) => i.code === 'too_small');
          expect(tooSmall).toBe(true);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('password too long is rejected', () => {
    fc.assert(
      fc.property(
        validEmailArb,
        fc.stringOf(fc.constantFrom(...'abcABC123'.split('')), { minLength: 129, maxLength: 200 }),
        (email, password) => {
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(false);
          if (!result.success) {
            const passwordIssues = result.error.issues.filter((i) => i.path[0] === 'password');
            expect(passwordIssues.length).toBeGreaterThan(0);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('multiple password violations are all identified', () => {
    fc.assert(
      fc.property(
        validEmailArb,
        // Generate passwords with no uppercase AND no digit (only lowercase, 8+ chars)
        fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), {
          minLength: 8,
          maxLength: 50,
        }),
        (email, password) => {
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(false);
          if (!result.success) {
            const messages = result.error.issues.map((i) => i.message);
            expect(messages).toContain('Must contain uppercase');
            expect(messages).toContain('Must contain digit');
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('password at exactly 8 chars with all requirements passes', () => {
    fc.assert(
      fc.property(
        validEmailArb,
        // Generate exactly 8-char passwords with uppercase, lowercase, and digit
        fc
          .tuple(
            fc.constantFrom('A', 'B', 'C', 'D', 'E'),
            fc.constantFrom('a', 'b', 'c', 'd', 'e'),
            fc.constantFrom('0', '1', '2', '3', '4'),
            fc.stringOf(fc.constantFrom(...'abcde'.split('')), { minLength: 5, maxLength: 5 }),
          )
          .map(([u, l, d, rest]) => u + l + d + rest),
        (email, password) => {
          expect(password.length).toBe(8);
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('password at exactly 128 chars with all requirements passes', () => {
    fc.assert(
      fc.property(
        validEmailArb,
        // Generate exactly 128-char passwords with uppercase, lowercase, and digit
        fc
          .tuple(
            fc.constantFrom('A', 'B', 'C'),
            fc.constantFrom('a', 'b', 'c'),
            fc.constantFrom('0', '1', '2'),
            fc.stringOf(fc.constantFrom(...'abcdefgh'.split('')), {
              minLength: 125,
              maxLength: 125,
            }),
          )
          .map(([u, l, d, rest]) => u + l + d + rest),
        (email, password) => {
          expect(password.length).toBe(128);
          const result = signInSchema.safeParse({ email, password });
          expect(result.success).toBe(true);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('email exceeding 254 chars is rejected', () => {
    fc.assert(
      fc.property(
        // Build emails that exceed 254 chars
        fc.integer({ min: 240, max: 260 }).map((len) => {
          const local = 'a'.repeat(len);
          return `${local}@example.com`;
        }),
        validPasswordArb,
        (email, password) => {
          if (email.length > 254) {
            const result = signInSchema.safeParse({ email, password });
            expect(result.success).toBe(false);
            if (!result.success) {
              const emailIssues = result.error.issues.filter((i) => i.path[0] === 'email');
              expect(emailIssues.length).toBeGreaterThan(0);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('arbitrary inputs: all expected violations are detected', () => {
    fc.assert(
      fc.property(
        fc.oneof(validEmailArb, printableStringArb(0, 100)),
        fc.oneof(validPasswordArb, printableStringArb(0, 200)),
        (email, password) => {
          const result = signInSchema.safeParse({ email, password });
          const emailValid = isValidEmailForZod(email);
          const pwViolations = getPasswordViolations(password);

          if (emailValid && pwViolations.length === 0) {
            // Should pass
            expect(result.success).toBe(true);
          } else {
            // Should fail
            expect(result.success).toBe(false);
            if (!result.success) {
              // Check email violations
              if (!emailValid) {
                const emailIssues = result.error.issues.filter((i) => i.path[0] === 'email');
                expect(emailIssues.length).toBeGreaterThan(0);
              }

              // Check password violations
              if (pwViolations.length > 0) {
                const actualPwViolations = getActualPasswordViolations(result as any);
                // If password length is violated, Zod may not check regex rules
                if (pwViolations.includes('password_length')) {
                  expect(actualPwViolations).toContain('password_length');
                } else {
                  // All regex violations should be reported
                  for (const v of pwViolations) {
                    expect(actualPwViolations).toContain(v);
                  }
                }
              }
            }
          }
        },
      ),
      { numRuns: 500 },
    );
  });
});
