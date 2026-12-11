import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import SettingsScreen from '../app/settings';
import { SAVED_MS } from '../components/Busy';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const mockSession = { email: 'sam@example.edu', signOut: jest.fn() };
jest.mock('../state/session', () => ({ useOptionalSession: () => mockSession }));

// The native picker has no jest build; pressing this stands in for choosing 1 Sept 2026,
// late in the evening local time, so a day lost to UTC would show (#302).
jest.mock('@react-native-community/datetimepicker', () => {
  const React = jest.requireActual('react');
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ onChange }: { onChange: (event: { type: string }, date: Date) => void }) =>
      React.createElement(
        Pressable,
        { testID: 'mock-date-picker', onPress: () => onChange({ type: 'set' }, new Date(2026, 8, 1, 23, 45)) },
        React.createElement(Text, null, 'Pick a date')
      ),
  };
});

/**
 * #315: Settings, behind the gear at the top of every tab: the look, the
 * semester's start date (#304) and hours, a confirmed new semester reset (#305),
 * help and the account.
 */

/** Settings in a semester store, with a way to read what the store holds after a save. */
function renderSettings(semester = { ...wallSemester, semesterStartDate: '2026-09-02' }) {
  let probe = '';
  function Probe() {
    const { semester: current } = useSemester();
    probe = `${current.weeklyCapacity}|${current.semesterStartDate ?? 'none'}`;
    return null;
  }
  render(
    <SemesterProvider initial={semester}>
      <SettingsScreen />
      <Probe />
    </SemesterProvider>
  );
  return { store: () => probe };
}

beforeEach(() => {
  mockPush.mockClear();
});

describe('Settings (#315)', () => {
  it('holds the look, the semester, help and the account', () => {
    renderSettings();
    expect(screen.getByTestId('appearance-picker')).toBeTruthy();
    expect(screen.getByTestId('settings-start-date')).toBeTruthy();
    expect(screen.getByTestId('settings-hours')).toBeTruthy();
    expect(screen.getByTestId('settings-new-semester')).toBeTruthy();
    expect(screen.getByTestId('open-welcome')).toBeTruthy();
    expect(screen.getByText('sam@example.edu')).toBeTruthy();
    expect(screen.getByTestId('log-out')).toBeTruthy();
  });

  it('puts the new semester action after Help and before Account (#355)', () => {
    renderSettings();
    expect(screen.getByText('Clears your courses and assignments')).toBeTruthy();
    const labels = screen.getAllByText(/^(Hours a week|Help|When this semester ends|Start a new semester|Account)$/);
    expect(labels.map((label) => label.props.children)).toEqual([
      'Hours a week', 'Help', 'When this semester ends', 'Start a new semester', 'Account',
    ]);
  });

  it('opens the welcome from How Crunch Week works', () => {
    renderSettings();
    fireEvent.press(screen.getByTestId('open-welcome'));
    expect(mockPush).toHaveBeenCalledWith('/welcome');
  });

  it('opens confirmation for a new semester; cancelling does not navigate (#305)', () => {
    renderSettings();
    const row = screen.getByTestId('settings-new-semester');
    fireEvent.press(row);
    expect(screen.getByTestId('new-semester-confirmation')).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('new-semester-cancel'));
    expect(screen.queryByTestId('new-semester-confirmation')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('the start date in Settings (#304)', () => {
  // The week is worked out from the date and today, so it is not fixed here.
  it('shows the date and the week it gives', () => {
    renderSettings();
    expect(screen.getByLabelText(/^Start date, (Sep 2, 2026|2 Sept? 2026), Week \d+ of 15$/)).toBeTruthy();
  });

  it('changes the start date in two taps and a save, and everything uses it', async () => {
    const { store } = renderSettings();
    fireEvent.press(screen.getByTestId('settings-start-date'));
    fireEvent.press(screen.getByTestId('semester-start-button'));
    fireEvent.press(screen.getByTestId('mock-date-picker'));
    expect(screen.getByTestId('settings-start-week')).toHaveTextContent(/Week 1 starts Monday/);

    fireEvent.press(screen.getByTestId('settings-start-save'));
    await waitFor(() => expect(store()).toMatch(/\|2026-09-01$/));
    expect(screen.queryByTestId('settings-start-save')).toBeNull();
    expect(screen.getByTestId('settings-start-saved')).toBeTruthy();
  });

  it('closes without saving when nothing changed', () => {
    const { store } = renderSettings();
    fireEvent.press(screen.getByTestId('settings-start-date'));
    fireEvent.press(screen.getByTestId('settings-start-save'));
    expect(screen.queryByTestId('settings-start-save')).toBeNull();
    expect(screen.queryByTestId('settings-start-saved')).toBeNull();
    expect(store()).toMatch(/\|2026-09-02$/);
  });
});

describe('the hours a week in Settings', () => {
  it('changes the hours with the same picker as the welcome', async () => {
    const { store } = renderSettings();
    fireEvent.press(screen.getByTestId('settings-hours'));
    fireEvent.press(screen.getByTestId('settings-hours-input-more'));
    fireEvent.press(screen.getByTestId('settings-hours-input-more'));
    fireEvent.press(screen.getByTestId('settings-hours-save'));

    await waitFor(() => expect(store()).toMatch(/^12\|/));
    expect(screen.getByTestId('settings-hours-saved')).toBeTruthy();
  });

  it('says what is wrong with hours that are not whole hours in range, and keeps them', () => {
    const { store } = renderSettings();
    fireEvent.press(screen.getByTestId('settings-hours'));
    fireEvent.changeText(screen.getByTestId('settings-hours-input'), '0');
    fireEvent.press(screen.getByTestId('settings-hours-save'));

    expect(screen.getByTestId('settings-problem')).toHaveTextContent('Enter whole hours from 1 to 80.');
    expect(screen.getByTestId('settings-hours-save')).toBeTruthy();
    expect(store()).toMatch(/^10\|/);
  });

  it('lets Saved go after a moment', async () => {
    renderSettings();
    fireEvent.press(screen.getByTestId('settings-hours'));
    fireEvent.press(screen.getByTestId('settings-hours-input-pick-15'));
    fireEvent.press(screen.getByTestId('settings-hours-save'));
    await screen.findByTestId('settings-hours-saved');

    await act(() => new Promise((resolve) => setTimeout(resolve, SAVED_MS + 50)));
    expect(screen.queryByTestId('settings-hours-saved')).toBeNull();
  });
});
