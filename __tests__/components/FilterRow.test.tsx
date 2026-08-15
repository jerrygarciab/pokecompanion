import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock react-native
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

import React from 'react';

import { FilterRow } from '../../components/FilterRow';

describe('FilterRow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('mobile mode (isDesktop=false)', () => {
    it('renders a horizontal ScrollView', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Type',
        isDesktop: false,
        accessibilityLabel: 'Filter by type',
        children: child,
      });

      // The outer container is a View
      expect(result.type).toBe('View');
      // Inside should be a ScrollView
      const scrollView = result.props.children;
      expect(scrollView.type).toBe('ScrollView');
      expect(scrollView.props.horizontal).toBe(true);
      expect(scrollView.props.showsHorizontalScrollIndicator).toBe(false);
    });

    it('renders the section label inside the ScrollView', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Gen',
        isDesktop: false,
        accessibilityLabel: 'Filter by generation',
        children: child,
      });

      const scrollView = result.props.children;
      // ScrollView children: the contentContainerStyle wraps a Text label + children
      const scrollChildren = scrollView.props.children;
      // First child of ScrollView should be the Text label
      const labelElement = scrollChildren[0];
      expect(labelElement.type).toBe('Text');
      expect(labelElement.props.children).toBe('Gen');
    });

    it('renders children inside the ScrollView', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip Content');

      const result = FilterRow({
        label: 'Ability',
        isDesktop: false,
        accessibilityLabel: 'Filter by ability',
        children: child,
      });

      const scrollView = result.props.children;
      const scrollChildren = scrollView.props.children;
      // Children should appear after the label
      expect(scrollChildren[1]).toBe(child);
    });
  });

  describe('desktop mode (isDesktop=true)', () => {
    it('renders a wrapping View instead of ScrollView', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Type',
        isDesktop: true,
        accessibilityLabel: 'Filter by type',
        children: child,
      });

      // The outer container is a View
      expect(result.type).toBe('View');
      // The children should be: Text label + View (chips container)
      const children = result.props.children;
      // Should NOT contain a ScrollView anywhere
      const hasScrollView = JSON.stringify(result).includes('"ScrollView"');
      expect(hasScrollView).toBe(false);
    });

    it('renders chips in a View with flexWrap wrap and gap 8', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Type',
        isDesktop: true,
        accessibilityLabel: 'Filter by type',
        children: child,
      });

      // Find the desktop chips container (second child after the label)
      const outerChildren = result.props.children;
      // In desktop mode, structure is: [Text (label), View (chips container)]
      const label = outerChildren[0];
      const chipsContainer = outerChildren[1];

      expect(label.type).toBe('Text');
      expect(chipsContainer.type).toBe('View');
      expect(chipsContainer.props.style.flexWrap).toBe('wrap');
      expect(chipsContainer.props.style.gap).toBe(8);
    });

    it('renders the section label text', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Ability',
        isDesktop: true,
        accessibilityLabel: 'Filter by ability',
        children: child,
      });

      const outerChildren = result.props.children;
      const label = outerChildren[0];
      expect(label.type).toBe('Text');
      expect(label.props.children).toBe('Ability');
    });

    it('renders children inside the chips container', () => {
      const child1 = React.createElement('View', { key: 'chip1' }, 'Chip 1');
      const child2 = React.createElement('View', { key: 'chip2' }, 'Chip 2');
      const children = [child1, child2];

      const result = FilterRow({
        label: 'Type',
        isDesktop: true,
        accessibilityLabel: 'Filter by type',
        children,
      });

      const outerChildren = result.props.children;
      const chipsContainer = outerChildren[1];
      expect(chipsContainer.props.children).toBe(children);
    });
  });

  describe('accessibility', () => {
    it('sets accessibilityRole="toolbar" on the row container (mobile)', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Type',
        isDesktop: false,
        accessibilityLabel: 'Filter by type',
        children: child,
      });

      expect(result.props.accessibilityRole).toBe('toolbar');
    });

    it('sets accessibilityRole="toolbar" on the row container (desktop)', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Type',
        isDesktop: true,
        accessibilityLabel: 'Filter by type',
        children: child,
      });

      expect(result.props.accessibilityRole).toBe('toolbar');
    });

    it('applies the accessibilityLabel to the row container (mobile)', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Gen',
        isDesktop: false,
        accessibilityLabel: 'Filter by generation',
        children: child,
      });

      expect(result.props.accessibilityLabel).toBe('Filter by generation');
    });

    it('applies the accessibilityLabel to the row container (desktop)', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Ability',
        isDesktop: true,
        accessibilityLabel: 'Filter by ability',
        children: child,
      });

      expect(result.props.accessibilityLabel).toBe('Filter by ability');
    });
  });

  describe('section label styling', () => {
    it('renders label with small font size and bold weight', () => {
      const child = React.createElement('View', { key: 'chip1' }, 'Chip');

      const result = FilterRow({
        label: 'Type',
        isDesktop: true,
        accessibilityLabel: 'Filter by type',
        children: child,
      });

      const outerChildren = result.props.children;
      const label = outerChildren[0];
      expect(label.props.style.fontSize).toBe(11);
      expect(label.props.style.fontWeight).toBe('700');
    });
  });
});
