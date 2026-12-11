import { fireEvent, render, screen } from '@testing-library/react-native';
import React, { useState } from 'react';
import { Platform } from 'react-native';
import { SemesterStartPicker } from '../components/SemesterStartPicker';

/**
 * Usability test 2: in the iPhone calendar, scrolling the year wheel picked a
 * year at once, and the calendar closed, so a tester ended up on January 2027
 * without noticing. On iPhone the calendar now stays open after each change,
 * with the full date (year included) showing above it, until Done is tapped.
 */
let mockNextDate = new Date(2027, 0, 20);
jest.mock('@react-native-community/datetimepicker', () => {
  const React = jest.requireActual('react');
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ onChange }: { onChange: (event: { type: string }, date: Date) => void }) =>
      React.createElement(
        Pressable,
        { testID: 'mock-date-picker', onPress: () => onChange({ type: 'set' }, mockNextDate) },
        React.createElement(Text, null, 'Pick a date')
      ),
  };
});

function Field() {
  const [value, setValue] = useState<string | null>('2026-01-09');
  return <SemesterStartPicker value={value} onChange={setValue} />;
}

const original = Platform.OS;
afterEach(() => {
  Object.defineProperty(Platform, 'OS', { value: original, configurable: true });
});
const on = (os: 'ios' | 'android') => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });

describe('the start date calendar on iPhone', () => {
  beforeEach(() => on('ios'));

  it('stays open after a change, showing the new date with its year', () => {
    render(<Field />);
    fireEvent.press(screen.getByTestId('semester-start-button'));
    mockNextDate = new Date(2027, 0, 20);
    fireEvent.press(screen.getByTestId('mock-date-picker'));

    expect(screen.getByTestId('mock-date-picker')).toBeTruthy();
    expect(screen.getByTestId('semester-start-button')).toHaveProp(
      'accessibilityLabel',
      expect.stringContaining('2027')
    );
  });

  it('lets the student put the year back before closing', () => {
    render(<Field />);
    fireEvent.press(screen.getByTestId('semester-start-button'));
    mockNextDate = new Date(2027, 0, 20);
    fireEvent.press(screen.getByTestId('mock-date-picker'));
    mockNextDate = new Date(2026, 0, 12);
    fireEvent.press(screen.getByTestId('mock-date-picker'));
    expect(screen.getByTestId('semester-start-button')).toHaveProp(
      'accessibilityLabel',
      expect.stringContaining('2026')
    );
  });

  it('closes with Done', () => {
    render(<Field />);
    fireEvent.press(screen.getByTestId('semester-start-button'));
    fireEvent.press(screen.getByTestId('mock-date-picker'));
    fireEvent.press(screen.getByRole('button', { name: 'Done choosing the date' }));
    expect(screen.queryByTestId('mock-date-picker')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done choosing the date' })).toBeNull();
  });
});

describe('on Android', () => {
  it('the system dialog still closes itself once a day is picked', () => {
    on('android');
    render(<Field />);
    fireEvent.press(screen.getByTestId('semester-start-button'));
    fireEvent.press(screen.getByTestId('mock-date-picker'));
    expect(screen.queryByTestId('mock-date-picker')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done choosing the date' })).toBeNull();
  });
});
