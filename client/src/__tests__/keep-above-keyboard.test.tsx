import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Keyboard, Platform, ScrollView } from 'react-native';
import LoginScreen from '../app/login';
import { KEYBOARD_GAP, scrollToShow } from '../lib/keep-above-keyboard';
import { SessionProvider } from '../state/session';

/**
 * #260 (phone review, 1 Dec 2026): on the sign-in screen the keyboard opened
 * over the bottom of the form, hiding the Log in button. The whole card, button
 * included, should move up above the keyboard.
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));

describe('scrollToShow', () => {
  it('scrolls just far enough for the bottom of the form to clear the keyboard', () => {
    // Form from 300 to 700; 500 points of screen are left above the keyboard.
    expect(scrollToShow({ top: 300, bottom: 700 }, 500, 0)).toBe(700 + KEYBOARD_GAP - 500);
  });

  it('does not move a form that already shows', () => {
    expect(scrollToShow({ top: 50, bottom: 300 }, 500, 0)).toBe(0);
  });

  it('never scrolls back up from where the student is', () => {
    expect(scrollToShow({ top: 300, bottom: 700 }, 500, 260)).toBe(260);
  });

  it('stops with the top of a tall form at the top, so the boxes stay in sight', () => {
    expect(scrollToShow({ top: 100, bottom: 900 }, 400, 0)).toBe(100);
  });
});

describe('the sign-in card and the keyboard', () => {
  const realOS = Platform.OS;
  afterEach(() => {
    Platform.OS = realOS;
    jest.restoreAllMocks();
  });

  function setUp(os: 'ios' | 'android') {
    Platform.OS = os;
    const handlers: Record<string, (e: { endCoordinates: { height: number } }) => void> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, handler: never) => {
      handlers[event] = handler;
      return { remove: jest.fn() };
    }) as never);
    const scrollTo = jest.fn();
    jest.spyOn(ScrollView.prototype as unknown as { scrollTo: () => void }, 'scrollTo').mockImplementation(scrollTo);
    render(
      <SessionProvider>
        <LoginScreen />
      </SessionProvider>
    );
    const scroll = screen.UNSAFE_getByType(ScrollView);
    fireEvent(scroll, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } } });
    fireEvent(screen.getByTestId('login-card'), 'layout', {
      nativeEvent: { layout: { x: 24, y: 260, width: 342, height: 420 } },
    });
    return { handlers, scrollTo };
  }

  it('on iOS, moves the card up as the keyboard opens, so its bottom is above it', () => {
    const { handlers, scrollTo } = setUp('ios');
    act(() => handlers.keyboardWillShow({ endCoordinates: { height: 336 } }));
    // Card bottom 680, plus the gap, against 844 - 336 = 508 points left.
    expect(scrollTo).toHaveBeenCalledWith({ y: 680 + KEYBOARD_GAP - 508, animated: true });
  });

  it('on Android, where the screen has already shrunk, uses the new height', () => {
    const { handlers, scrollTo } = setUp('android');
    fireEvent(screen.UNSAFE_getByType(ScrollView), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 520 } },
    });
    act(() => handlers.keyboardDidShow({ endCoordinates: { height: 324 } }));
    expect(scrollTo).toHaveBeenCalledWith({ y: 680 + KEYBOARD_GAP - 520, animated: true });
  });
});
