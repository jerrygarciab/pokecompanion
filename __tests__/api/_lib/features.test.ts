import * as fc from 'fast-check';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { loadFeatures, PRESETS, type AppEnv } from '../../../api/_lib/features';

/**
 * Property 16: Feature flag resolution from APP_ENV
 *
 * **Validates: Requirements 10.1, 10.2, 10.6**
 *
 * - For any valid APP_ENV value ("personal", "friends", "public"),
 *   loadFeatures() returns exactly the corresponding PRESETS entry.
 * - For any invalid/missing APP_ENV value (arbitrary strings, undefined, empty),
 *   loadFeatures() returns PRESETS.personal and triggers a console.warn.
 */

const VALID_ENVS: AppEnv[] = ['personal', 'friends', 'public'];

describe('Property 16: Feature flag resolution from APP_ENV', () => {
  const originalEnv = process.env.APP_ENV;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.APP_ENV;
    } else {
      process.env.APP_ENV = originalEnv;
    }
    warnSpy.mockRestore();
  });

  it('valid APP_ENV values return the corresponding preset', () => {
    fc.assert(
      fc.property(fc.constantFrom(...VALID_ENVS), (env) => {
        process.env.APP_ENV = env;
        const result = loadFeatures();
        expect(result).toEqual(PRESETS[env]);
        expect(warnSpy).not.toHaveBeenCalled();
      }),
      { numRuns: 100 },
    );
  });

  it('invalid APP_ENV values return personal preset with warning', () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => !VALID_ENVS.includes(s as AppEnv)),
        (invalidEnv) => {
          warnSpy.mockClear();
          process.env.APP_ENV = invalidEnv;
          const result = loadFeatures();
          expect(result).toEqual(PRESETS.personal);
          expect(warnSpy).toHaveBeenCalledTimes(1);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('missing (undefined) APP_ENV returns personal preset with warning', () => {
    delete process.env.APP_ENV;
    warnSpy.mockClear();
    const result = loadFeatures();
    expect(result).toEqual(PRESETS.personal);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('defaulting to "personal"'));
  });

  it('empty string APP_ENV returns personal preset with warning', () => {
    process.env.APP_ENV = '';
    warnSpy.mockClear();
    const result = loadFeatures();
    expect(result).toEqual(PRESETS.personal);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});
