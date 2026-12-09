import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { CapacityEditor } from '../components/CapacityEditor';
import { HelpButton } from '../components/HelpButton';
import { LogOutButton } from '../components/LogOutButton';
import { SettingsButton } from '../components/SettingsButton';
import { WeekHoursEditor } from '../components/WeekHoursEditor';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../state/session', () => ({
  useOptionalSession: () => ({ email: 'sam@example.edu', signOut: jest.fn() }),
}));

const expectVisibleTarget = (id: string) => {
  expect(screen.getByTestId(id)).toHaveStyle({ minHeight: 44, minWidth: 44 });
};

describe('44-point visible controls (#242)', () => {
  it('gives Help and Log out their own boxes of at least 44 points, not just hitSlop', () => {
    render(<><HelpButton /><LogOutButton /></>);
    for (const id of ['open-welcome', 'log-out']) {
      const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(44);
      expect(style.minWidth).toBeGreaterThanOrEqual(44);
    }
  });

  it('gives the Settings button a 44-point box (#315)', () => {
    render(<SettingsButton />);
    expectVisibleTarget('open-settings');
  });

  it('enlarges weekly-hours Change, input, Save and Cancel', () => {
    render(<CapacityEditor capacity={15} onSave={async () => {}} />);
    expectVisibleTarget('capacity-change');
    fireEvent.press(screen.getByTestId('capacity-change'));
    expect(screen.getByTestId('capacity-input')).toHaveStyle({ minHeight: 44 });
    expectVisibleTarget('capacity-save');
    expectVisibleTarget('capacity-cancel');
  });

  it('enlarges one-week Change, reset, input, Save and Cancel', () => {
    render(<WeekHoursEditor week={9} weeklyCapacity={15} ownHours={5} onSave={async () => {}} />);
    expectVisibleTarget('own-week-hours-change');
    expectVisibleTarget('own-week-hours-clear');
    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    expect(screen.getByTestId('own-week-hours-input')).toHaveStyle({ minHeight: 44 });
    expectVisibleTarget('own-week-hours-save');
    expectVisibleTarget('own-week-hours-cancel');
  });
});
