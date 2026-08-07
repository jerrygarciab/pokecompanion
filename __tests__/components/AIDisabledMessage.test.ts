import { describe, it, expect, vi } from 'vitest';

// Mock react-native
vi.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  StyleSheet: {
    create: (styles: Record<string, unknown>) => styles,
  },
}));

import { AIDisabledMessage } from '../../components/AIDisabledMessage';

describe('AIDisabledMessage', () => {
  it('renders without crashing', () => {
    const result = AIDisabledMessage({});
    expect(result).not.toBeNull();
  });

  it('has accessibilityRole="alert"', () => {
    const result = AIDisabledMessage({});
    expect(result.props.accessibilityRole).toBe('alert');
  });

  it('displays the connectivity required message', () => {
    const result = AIDisabledMessage({});
    const children = result.props.children;
    // children[0] is the icon, children[1] is the message text
    const messageText = children[1];
    expect(messageText.props.children).toContain('AI features require an internet connection');
  });

  it('mentions both Team Builder and Battle Assistant', () => {
    const result = AIDisabledMessage({});
    const children = result.props.children;
    const messageText = children[1];
    const text = Array.isArray(messageText.props.children)
      ? messageText.props.children.join('')
      : messageText.props.children;
    expect(text).toContain('Team Builder');
    expect(text).toContain('Battle Assistant');
  });
});
