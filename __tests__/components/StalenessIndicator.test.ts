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

import { StalenessIndicator } from '../../components/StalenessIndicator';

describe('StalenessIndicator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns null when device is online', () => {
    mockUseUIStore.mockReturnValue({ isOffline: false });

    const result = StalenessIndicator({ lastUpdated: Date.now() - 60000 });
    expect(result).toBeNull();
  });

  it('returns null when lastUpdated is null', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });

    const result = StalenessIndicator({ lastUpdated: null });
    expect(result).toBeNull();
  });

  it('renders when offline and lastUpdated is provided', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });
    vi.setSystemTime(new Date('2024-01-15T12:00:00Z'));

    const lastUpdated = new Date('2024-01-15T10:00:00Z').getTime();
    const result = StalenessIndicator({ lastUpdated });
    expect(result).not.toBeNull();
  });

  it('shows "just now" for recent data', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });
    vi.setSystemTime(new Date('2024-01-15T12:00:00Z'));

    const lastUpdated = Date.now() - 30000; // 30 seconds ago
    const result = StalenessIndicator({ lastUpdated });
    const textChild = result.props.children;
    expect(textChild.props.children).toContain('just now');
  });

  it('shows minutes for data updated minutes ago', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });
    vi.setSystemTime(new Date('2024-01-15T12:00:00Z'));

    const lastUpdated = Date.now() - 5 * 60 * 1000; // 5 minutes ago
    const result = StalenessIndicator({ lastUpdated });
    const textChild = result.props.children;
    expect(textChild.props.children).toContain('5 minutes ago');
  });

  it('shows hours for data updated hours ago', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });
    vi.setSystemTime(new Date('2024-01-15T12:00:00Z'));

    const lastUpdated = Date.now() - 3 * 60 * 60 * 1000; // 3 hours ago
    const result = StalenessIndicator({ lastUpdated });
    const textChild = result.props.children;
    expect(textChild.props.children).toContain('3 hours ago');
  });

  it('shows days for data updated days ago', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });
    vi.setSystemTime(new Date('2024-01-15T12:00:00Z'));

    const lastUpdated = Date.now() - 2 * 24 * 60 * 60 * 1000; // 2 days ago
    const result = StalenessIndicator({ lastUpdated });
    const textChild = result.props.children;
    expect(textChild.props.children).toContain('2 days ago');
  });

  it('includes "Cached data" prefix', () => {
    mockUseUIStore.mockReturnValue({ isOffline: true });
    vi.setSystemTime(new Date('2024-01-15T12:00:00Z'));

    const lastUpdated = Date.now() - 60000;
    const result = StalenessIndicator({ lastUpdated });
    const textChild = result.props.children;
    const text = Array.isArray(textChild.props.children)
      ? textChild.props.children.join('')
      : textChild.props.children;
    expect(text).toContain('Cached data');
  });
});
