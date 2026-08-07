import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock useBreakpoint to control breakpoint behavior
const mockUseBreakpoint = vi.fn();
vi.mock('../../hooks/useBreakpoint', () => ({
  useBreakpoint: (...args: unknown[]) => mockUseBreakpoint(...args),
}));

// Mock react-native View and StyleSheet
vi.mock('react-native', () => ({
  View: 'View',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

// Mock React.createElement to capture component tree structure
vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    default: actual,
  };
});

import React from 'react';

import { ResponsiveLayout } from '../../components/ResponsiveLayout';

describe('ResponsiveLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('mobile mode (width < 768)', () => {
    beforeEach(() => {
      mockUseBreakpoint.mockReturnValue({ isDesktop: false, isMobile: true, width: 375 });
    });

    it('renders only master content in mobile mode', () => {
      const masterContent = React.createElement('div', { key: 'master' }, 'Master');
      const detailContent = React.createElement('div', { key: 'detail' }, 'Detail');

      const result = ResponsiveLayout({
        desktopLayout: 'master-detail',
        masterContent,
        detailContent,
      });

      // In mobile mode, the result should be a single View wrapping masterContent
      expect(result).not.toBeNull();
      expect(result.props.children).toBe(masterContent);
    });

    it('renders only master content for chat-sidebar mode too', () => {
      const chatContent = React.createElement('div', { key: 'chat' }, 'Chat');
      const sidebarContent = React.createElement('div', { key: 'sidebar' }, 'Sidebar');

      const result = ResponsiveLayout({
        desktopLayout: 'chat-sidebar',
        masterContent: chatContent,
        detailContent: sidebarContent,
      });

      expect(result.props.children).toBe(chatContent);
    });
  });

  describe('desktop mode (width >= 768)', () => {
    beforeEach(() => {
      mockUseBreakpoint.mockReturnValue({ isDesktop: true, isMobile: false, width: 1024 });
    });

    it('renders both panels in master-detail mode', () => {
      const masterContent = React.createElement('div', { key: 'master' }, 'Master');
      const detailContent = React.createElement('div', { key: 'detail' }, 'Detail');

      const result = ResponsiveLayout({
        desktopLayout: 'master-detail',
        masterContent,
        detailContent,
      });

      // Desktop container with row layout should have two children
      const children = result.props.children;
      expect(children).toHaveLength(2);
    });

    it('renders both panels in chat-sidebar mode', () => {
      const chatContent = React.createElement('div', { key: 'chat' }, 'Chat');
      const sidebarContent = React.createElement('div', { key: 'sidebar' }, 'Sidebar');

      const result = ResponsiveLayout({
        desktopLayout: 'chat-sidebar',
        masterContent: chatContent,
        detailContent: sidebarContent,
      });

      const children = result.props.children;
      expect(children).toHaveLength(2);
    });

    it('applies sidebarMinWidth to the detail/sidebar panel', () => {
      const masterContent = React.createElement('div', { key: 'master' }, 'Master');
      const detailContent = React.createElement('div', { key: 'detail' }, 'Detail');

      const result = ResponsiveLayout({
        desktopLayout: 'chat-sidebar',
        masterContent,
        detailContent,
        sidebarMinWidth: 400,
      });

      // The second child (sidebar panel) should have minWidth style
      const sidebarPanel = result.props.children[1];
      const styles = sidebarPanel.props.style;
      const hasMinWidth = Array.isArray(styles)
        ? styles.some((s: Record<string, unknown>) => s && s.minWidth === 400)
        : styles?.minWidth === 400;
      expect(hasMinWidth).toBe(true);
    });

    it('uses default sidebarMinWidth of 320', () => {
      const masterContent = React.createElement('div', { key: 'master' }, 'Master');
      const detailContent = React.createElement('div', { key: 'detail' }, 'Detail');

      const result = ResponsiveLayout({
        desktopLayout: 'master-detail',
        masterContent,
        detailContent,
      });

      const detailPanel = result.props.children[1];
      const styles = detailPanel.props.style;
      const hasMinWidth = Array.isArray(styles)
        ? styles.some((s: Record<string, unknown>) => s && s.minWidth === 320)
        : styles?.minWidth === 320;
      expect(hasMinWidth).toBe(true);
    });
  });

  describe('breakpoint parameter', () => {
    it('passes custom breakpoint to useBreakpoint', () => {
      mockUseBreakpoint.mockReturnValue({ isDesktop: false, isMobile: true, width: 900 });

      const masterContent = React.createElement('div', { key: 'master' }, 'Master');
      const detailContent = React.createElement('div', { key: 'detail' }, 'Detail');

      ResponsiveLayout({
        breakpoint: 1024,
        desktopLayout: 'master-detail',
        masterContent,
        detailContent,
      });

      expect(mockUseBreakpoint).toHaveBeenCalledWith(1024);
    });

    it('uses default breakpoint 768 when not specified', () => {
      mockUseBreakpoint.mockReturnValue({ isDesktop: true, isMobile: false, width: 800 });

      const masterContent = React.createElement('div', { key: 'master' }, 'Master');
      const detailContent = React.createElement('div', { key: 'detail' }, 'Detail');

      ResponsiveLayout({
        desktopLayout: 'master-detail',
        masterContent,
        detailContent,
      });

      expect(mockUseBreakpoint).toHaveBeenCalledWith(768);
    });
  });
});
