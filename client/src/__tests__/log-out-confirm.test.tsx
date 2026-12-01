import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Alert, Platform } from 'react-native';
import { LogOutButton } from '../components/LogOutButton';

/**
 * Usability test (30 Nov 2026): a participant asked for a confirmation before
 * logging out, since the button sits next to Help and one tap ended the session.
 */

const mockSignOut = jest.fn();
jest.mock('../state/session', () => ({
  useOptionalSession: () => ({ email: 'sam@example.com', signOut: mockSignOut }),
}));

beforeEach(() => {
  mockSignOut.mockReset();
  jest.restoreAllMocks();
});

describe('Log out asks first', () => {
  it('does not log out on the first tap; it asks', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    render(<LogOutButton />);
    fireEvent.press(screen.getByTestId('log-out'));
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(
      'Log out?',
      'You are signed in as sam@example.com.',
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
        expect.objectContaining({ text: 'Log out', style: 'destructive' }),
      ])
    );
  });

  it('logs out when the student confirms', () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === 'Log out')?.onPress?.();
    });
    render(<LogOutButton />);
    fireEvent.press(screen.getByTestId('log-out'));
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('stays signed in when the student cancels', () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === 'Cancel')?.onPress?.();
    });
    render(<LogOutButton />);
    fireEvent.press(screen.getByTestId('log-out'));
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('asks with the browser\'s own dialog on the web, where Alert shows nothing', () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const confirm = jest.fn(() => true);
    (globalThis as { confirm?: (message: string) => boolean }).confirm = confirm;
    try {
      render(<LogOutButton />);
      fireEvent.press(screen.getByTestId('log-out'));
      expect(confirm).toHaveBeenCalledWith('Log out of sam@example.com?');
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
      delete (globalThis as { confirm?: unknown }).confirm;
    }
  });
});
