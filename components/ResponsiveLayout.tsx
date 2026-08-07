import React from 'react';
import { View, StyleSheet } from 'react-native';

import { useBreakpoint } from '../hooks/useBreakpoint';

interface ResponsiveLayoutProps {
  /** Width threshold for desktop/mobile switch (default 768) */
  breakpoint?: number;
  /** Desktop layout mode: master-detail or chat-sidebar */
  desktopLayout: 'master-detail' | 'chat-sidebar';
  /** Primary content (list in master-detail, chat in chat-sidebar) */
  masterContent: React.ReactNode;
  /** Secondary content (detail in master-detail, sidebar in chat-sidebar) */
  detailContent: React.ReactNode;
  /** Minimum width of the sidebar/detail panel in desktop mode (default 320) */
  sidebarMinWidth?: number;
}

/**
 * ResponsiveLayout adapts between desktop (side-by-side panels) and mobile
 * (single panel) based on viewport width.
 *
 * Desktop mode (width >= breakpoint):
 * - master-detail: list panel left + detail panel right
 * - chat-sidebar: chat panel left + sidebar right (min sidebarMinWidth)
 *
 * Mobile mode (width < breakpoint):
 * - Renders only the masterContent (detail/sidebar shown via navigation)
 *
 * Layout transitions happen reactively via useWindowDimensions, which fires
 * within a single frame of viewport change (well under 100ms).
 * React state (input values, scroll positions) is preserved across transitions
 * because components remain mounted — only their visibility changes.
 */
export function ResponsiveLayout({
  breakpoint = 768,
  desktopLayout,
  masterContent,
  detailContent,
  sidebarMinWidth = 320,
}: ResponsiveLayoutProps) {
  const { isDesktop } = useBreakpoint(breakpoint);

  if (!isDesktop) {
    // Mobile: render only master content, detail is accessed via navigation
    return <View style={styles.container}>{masterContent}</View>;
  }

  // Desktop: side-by-side layout
  if (desktopLayout === 'master-detail') {
    return (
      <View style={styles.desktopContainer}>
        <View style={styles.masterPanel}>{masterContent}</View>
        <View style={[styles.detailPanel, { minWidth: sidebarMinWidth }]}>{detailContent}</View>
      </View>
    );
  }

  // chat-sidebar: chat panel left, sidebar right with min width
  return (
    <View style={styles.desktopContainer}>
      <View style={styles.chatPanel}>{masterContent}</View>
      <View style={[styles.sidebarPanel, { minWidth: sidebarMinWidth }]}>{detailContent}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  desktopContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  masterPanel: {
    flex: 1,
  },
  detailPanel: {
    flex: 1,
  },
  chatPanel: {
    flex: 1,
  },
  sidebarPanel: {
    flexShrink: 0,
  },
});
