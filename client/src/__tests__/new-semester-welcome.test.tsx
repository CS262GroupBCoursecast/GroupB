import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import WelcomeScreen from '../app/welcome';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, canGoBack: () => false, back: jest.fn() }),
  useLocalSearchParams: () => ({ newSemester: '1' }),
}));
jest.mock('@react-native-community/datetimepicker', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: () => React.createElement(View) };
});

test('the new-semester route opens the required date step without new-account controls', () => {
  render(<SemesterProvider initial={{ ...wallSemester, semesterWeeks: 12, semesterStartDate: null, courses: [], tasks: [], weekHours: [] }}><WelcomeScreen /></SemesterProvider>);
  expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 2 of 4');
  expect(screen.getByText('Set your semester start date')).toBeTruthy();
  expect(screen.queryByTestId('welcome-skip')).toBeNull();
  expect(screen.getByTestId('welcome-weeks')).toHaveProp('value', '12');
  expect(screen.queryByText(/Your account:/)).toBeNull();
  fireEvent.press(screen.getByTestId('welcome-save-start'));
  expect(screen.getByTestId('welcome-start-problem')).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
});
