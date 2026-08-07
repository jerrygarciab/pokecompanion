/**
 * Property 17: Viewport breakpoint determines layout mode
 *
 * For any viewport width value, widths below 768px SHALL produce mobile layout mode,
 * and widths of 768px or above SHALL produce desktop layout mode. The function SHALL
 * be deterministic — the same width always produces the same mode.
 *
 * **Validates: Requirements 12.1**
 */
import fc from 'fast-check';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock react-native's useWindowDimensions
const mockUseWindowDimensions = vi.fn();
vi.mock('react-native', () => ({
  useWindowDimensions: () => mockUseWindowDimensions(),
}));

import { useBreakpoint } from '../../hooks/useBreakpoint';

describe('Property 17: Viewport breakpoint determines layout mode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('widths below 768 always produce mobile mode (isMobile=true, isDesktop=false)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 767 }), (width) => {
        mockUseWindowDimensions.mockReturnValue({ width, height: 800 });
        const result = useBreakpoint();
        expect(result.isMobile).toBe(true);
        expect(result.isDesktop).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it('widths >= 768 always produce desktop mode (isDesktop=true, isMobile=false)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 768, max: 5000 }), (width) => {
        mockUseWindowDimensions.mockReturnValue({ width, height: 800 });
        const result = useBreakpoint();
        expect(result.isDesktop).toBe(true);
        expect(result.isMobile).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it('same width always produces the same result (deterministic)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), (width) => {
        mockUseWindowDimensions.mockReturnValue({ width, height: 800 });
        const result1 = useBreakpoint();
        const result2 = useBreakpoint();
        const result3 = useBreakpoint();
        expect(result1.isMobile).toBe(result2.isMobile);
        expect(result1.isDesktop).toBe(result2.isDesktop);
        expect(result1.width).toBe(result2.width);
        expect(result2.isMobile).toBe(result3.isMobile);
        expect(result2.isDesktop).toBe(result3.isDesktop);
        expect(result2.width).toBe(result3.width);
      }),
      { numRuns: 200 },
    );
  });

  it('isMobile and isDesktop are always mutually exclusive', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), (width) => {
        mockUseWindowDimensions.mockReturnValue({ width, height: 800 });
        const result = useBreakpoint();
        // Exactly one must be true, the other false
        expect(result.isMobile).not.toBe(result.isDesktop);
        // They can never both be true or both be false
        expect(result.isMobile === true && result.isDesktop === true).toBe(false);
        expect(result.isMobile === false && result.isDesktop === false).toBe(false);
      }),
      { numRuns: 200 },
    );
  });

  it('custom breakpoint: width >= B produces desktop, width < B produces mobile', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }), // width
        fc.integer({ min: 100, max: 2000 }), // custom breakpoint
        (width, breakpoint) => {
          mockUseWindowDimensions.mockReturnValue({ width, height: 800 });
          const result = useBreakpoint(breakpoint);

          if (width >= breakpoint) {
            expect(result.isDesktop).toBe(true);
            expect(result.isMobile).toBe(false);
          } else {
            expect(result.isMobile).toBe(true);
            expect(result.isDesktop).toBe(false);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
