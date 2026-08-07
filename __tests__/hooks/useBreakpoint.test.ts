import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock react-native's useWindowDimensions
const mockUseWindowDimensions = vi.fn();
vi.mock('react-native', () => ({
  useWindowDimensions: () => mockUseWindowDimensions(),
}));

import { useBreakpoint } from '../../hooks/useBreakpoint';

describe('useBreakpoint', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns isDesktop=true and isMobile=false when width >= 768', () => {
    mockUseWindowDimensions.mockReturnValue({ width: 1024, height: 768 });
    const result = useBreakpoint();
    expect(result.isDesktop).toBe(true);
    expect(result.isMobile).toBe(false);
    expect(result.width).toBe(1024);
  });

  it('returns isDesktop=true at exactly 768px', () => {
    mockUseWindowDimensions.mockReturnValue({ width: 768, height: 1024 });
    const result = useBreakpoint();
    expect(result.isDesktop).toBe(true);
    expect(result.isMobile).toBe(false);
    expect(result.width).toBe(768);
  });

  it('returns isMobile=true when width < 768', () => {
    mockUseWindowDimensions.mockReturnValue({ width: 767, height: 1024 });
    const result = useBreakpoint();
    expect(result.isDesktop).toBe(false);
    expect(result.isMobile).toBe(true);
    expect(result.width).toBe(767);
  });

  it('returns isMobile=true for small phone widths', () => {
    mockUseWindowDimensions.mockReturnValue({ width: 375, height: 812 });
    const result = useBreakpoint();
    expect(result.isDesktop).toBe(false);
    expect(result.isMobile).toBe(true);
    expect(result.width).toBe(375);
  });

  it('uses custom breakpoint when provided', () => {
    mockUseWindowDimensions.mockReturnValue({ width: 900, height: 600 });
    const result = useBreakpoint(1024);
    expect(result.isDesktop).toBe(false);
    expect(result.isMobile).toBe(true);
  });

  it('uses custom breakpoint — at threshold', () => {
    mockUseWindowDimensions.mockReturnValue({ width: 1024, height: 600 });
    const result = useBreakpoint(1024);
    expect(result.isDesktop).toBe(true);
    expect(result.isMobile).toBe(false);
  });

  it('returns correct width value', () => {
    mockUseWindowDimensions.mockReturnValue({ width: 1440, height: 900 });
    const result = useBreakpoint();
    expect(result.width).toBe(1440);
  });
});
