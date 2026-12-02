import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import LoginScreen from '../app/login';
import { Auth, AuthResult } from '../lib/auth';
import { SessionProvider } from '../state/session';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
const mismatch = "That email and password don't match. Check your email for typos, or create an account.";
function fakeAuth() {
  return {
    checksPasswords: true,
    signIn: jest.fn(async (email: string): Promise<AuthResult> => ({ ok: true, email })),
    signUp: jest.fn(async (_name: string, email: string): Promise<AuthResult> => ({ ok: true, email })),
    signOut: jest.fn(async () => {}),
    requestOptions: jest.fn(async () => ({})),
  } satisfies Auth;
}
async function open(email = 'student@calvin.rxu', signup = true) {
  const auth = fakeAuth();
  render(<SessionProvider auth={auth}><LoginScreen /></SessionProvider>);
  if (signup) {
    fireEvent.press(screen.getByTestId('switch-mode'));
    fireEvent.changeText(screen.getByTestId('login-name'), 'Student');
  }
  fireEvent.changeText(screen.getByTestId('login-email'), email);
  fireEvent.changeText(screen.getByTestId('login-password'), 'test-password');
  return auth;
}
async function submit() { await act(async () => { fireEvent.press(screen.getByTestId('login-submit')); }); }

describe('sign-up email checks', () => {
  it('shows the suggestion on the first tap and sends nothing', async () => {
    const auth = await open(); await submit();
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(screen.getByText('Did you mean student@calvin.edu?')).toBeTruthy();
  });
  it('Use replaces only the domain and the next tap submits', async () => {
    const auth = await open('  Student+notes@gmial.com  '); await submit();
    fireEvent.press(screen.getByRole('button', { name: 'Use gmail.com' }));
    expect(screen.getByTestId('login-email').props.value).toBe('Student+notes@gmail.com');
    expect(screen.queryByTestId('login-email-note')).toBeNull();
    await submit();
    expect(auth.signUp).toHaveBeenCalledWith('Student', 'Student+notes@gmail.com', 'test-password');
  });
  it('Keep mine dismisses the note and the next tap submits the original email', async () => {
    const auth = await open(); await submit();
    fireEvent.press(screen.getByRole('button', { name: 'Keep mine' }));
    expect(screen.queryByTestId('login-email-note')).toBeNull();
    await submit(); expect(auth.signUp).toHaveBeenCalledWith('Student', 'student@calvin.rxu', 'test-password');
  });
  it('a second submit of the same email works without choosing Keep mine', async () => {
    const auth = await open(); await submit(); await submit();
    expect(auth.signUp).toHaveBeenCalledTimes(1);
  });
  it('editing the email clears the note and resets Keep mine', async () => {
    const auth = await open(); await submit();
    fireEvent.press(screen.getByRole('button', { name: 'Keep mine' }));
    fireEvent.changeText(screen.getByTestId('login-email'), 'other@calvin.rxu');
    expect(screen.queryByTestId('login-email-note')).toBeNull();
    await submit();
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(screen.getByText('Did you mean other@calvin.edu?')).toBeTruthy();
  });
  it('also allows the student to keep an uncommon ending', async () => {
    const auth = await open('student@odd.tld'); await submit();
    expect(screen.getByText("Check the end of your email: '.tld' isn't a common ending.")).toBeTruthy();
    expect(auth.signUp).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Keep mine' }));
    await submit(); expect(auth.signUp).toHaveBeenCalledTimes(1);
  });
  it('does not check domains in Log in mode', async () => {
    const auth = await open('student@calvin.rxu', false); await submit();
    expect(auth.signIn).toHaveBeenCalledTimes(1); expect(screen.queryByTestId('login-email-note')).toBeNull();
  });
  it('validates the form before checking its email domain', async () => {
    const auth = await open(); fireEvent.changeText(screen.getByTestId('login-name'), ''); await submit();
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(screen.getByTestId('login-message')).toHaveTextContent('Please enter your name, email and password.');
    expect(screen.queryByTestId('login-email-note')).toBeNull();
  });
  it('keeps sign-up errors unchanged, including invalid-email-or-password text', async () => {
    const auth = await open('student@calvin.edu');
    auth.signUp.mockResolvedValue({ ok: false, message: 'Invalid email or password' });
    await submit(); expect(screen.getByTestId('login-message')).toHaveTextContent('Invalid email or password');
    expect(screen.queryByText(mismatch)).toBeNull();
  });
});
