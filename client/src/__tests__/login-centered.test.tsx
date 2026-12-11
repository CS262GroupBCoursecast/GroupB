import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import LoginScreen from '../app/login';
import { SessionProvider } from '../state/session';

/**
 * #367: Log in and Create your account read as one centered block: the logo,
 * CRUNCH WEEK, title and subtitle centered over the card and the link under
 * it, in the middle of the screen, and no wider than 420 on a tablet or the
 * web. Inside the card the labels and fields stay left-aligned.
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);
const textStyle = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);

function renderLogin() {
  return render(<SessionProvider><LoginScreen /></SessionProvider>);
}

describe.each([
  ['Log in', 'Welcome back', false],
  ['Create your account', 'Create your account', true],
])('%s', (_mode, title, signUp) => {
  beforeEach(() => {
    renderLogin();
    if (signUp) fireEvent.press(screen.getByTestId('switch-mode'));
  });

  it('centers the header over the card', () => {
    expect(style('login-intro')).toMatchObject({ alignItems: 'center' });
    expect(textStyle(title)).toMatchObject({ textAlign: 'center' });
    expect(textStyle('CRUNCH WEEK')).toMatchObject({ textAlign: 'center' });
    expect(textStyle('Your semester, all in one place.')).toMatchObject({ textAlign: 'center' });
  });

  it('keeps the header, card and note in one column, at most 420 wide', () => {
    for (const id of ['login-intro', 'login-card', 'login-note']) {
      expect(style(id)).toMatchObject({ width: '100%', maxWidth: 420 });
    }
  });

  it('keeps the labels in the card left-aligned', () => {
    expect(textStyle('Email address').textAlign).toBeUndefined();
    expect(textStyle('Password').textAlign).toBeUndefined();
  });
});

it('centers the block on the screen, and keeps the card a direct part of the scrolling page (#157)', () => {
  renderLogin();
  // Walk up from the card to the scroll content: nothing between them may be another sized column.
  let node = screen.getByTestId('login-card').parent;
  const between: object[] = [];
  while (node && node.props.contentContainerStyle === undefined) {
    if (node.props.testID !== 'login-card') between.push(StyleSheet.flatten(node.props.style) ?? {});
    node = node.parent;
  }
  expect(StyleSheet.flatten(node?.props.contentContainerStyle)).toMatchObject({ flexGrow: 1, justifyContent: 'center', alignItems: 'center' });
  expect(between.filter((s) => 'maxWidth' in s || 'width' in s)).toEqual([]);
});
