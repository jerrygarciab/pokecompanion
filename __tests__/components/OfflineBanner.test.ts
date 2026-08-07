import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock uiStore
const mockUseUIStore = vi.fn();
vi.mock('../../stores/uiStore', () => ({
  useUIStore: (selector: (state: { isOffline: boolean }) => unknown) => selector(mockUseUIStore()),
}));

// Mock react-native
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

import { OfflineBanner } from '../../components/OfflineBanner';

describe('OfflineBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when device is online', () => {
    mockUseUIStore.mockReturnValue({ isOffline: false });

    const result = OfflineBanner({});
    expect(result).toBeNull();
  });

  it('renders a banner when device is offline', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });

    const result = OfflineBanner({});
    expect(result).not.toBeNull();
  });

  it('displays the correct offline message text', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });

    const result = OfflineBanner({});
    // The banner View contains a Text child with the message
    const textChild = result.props.children;
    expect(textChild.props.children).toBe('You are offline. Some features may be limited.');
  });

  it('has accessibilityRole="alert" for screen readers', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });

    const result = OfflineBanner({});
    expect(result.props.accessibilityRole).toBe('alert');
  });

  it('has accessibilityLiveRegion="assertive" for dynamic announcement', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });

    const result = OfflineBanner({});
    expect(result.props.accessibilityLiveRegion).toBe('assertive');
  });
});
