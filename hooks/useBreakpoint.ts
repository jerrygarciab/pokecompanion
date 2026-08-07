import { useWindowDimensions } from 'react-native';

const DEFAULT_BREAKPOINT = 768;

interface BreakpointResult {
  isDesktop: boolean;
  isMobile: boolean;
  width: number;
}

/**
 * Hook that returns responsive breakpoint state based on viewport width.
 * Uses React Native's useWindowDimensions which updates reactively on resize.
 *
 * @param breakpoint - Width threshold in pixels (default 768)
 * @returns Object with isDesktop, isMobile booleans and current width
 */
export function useBreakpoint(breakpoint: number = DEFAULT_BREAKPOINT): BreakpointResult {
  const { width } = useWindowDimensions();

  return {
    isDesktop: width >= breakpoint,
    isMobile: width < breakpoint,
    width,
  };
}
