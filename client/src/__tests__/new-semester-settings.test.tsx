import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import SettingsScreen from '../app/settings';
import { fetchSemester, startNewSemester } from '../lib/api';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
jest.mock('@react-native-community/datetimepicker', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: () => React.createElement(View) };
});
jest.mock('../lib/api', () => ({ ...jest.requireActual('../lib/api'), fetchSemester: jest.fn(), startNewSemester: jest.fn() }));
const fetchMock = jest.mocked(fetchSemester), resetMock = jest.mocked(startNewSemester);
const current = { ...wallSemester, weeklyCapacity: 23, semesterWeeks: 12, semesterStartDate: '2026-09-01', weekHours: [{ week: 4, hours: 6 }] };
const empty = { ...current, courses: [], tasks: [], weekHours: [], semesterStartDate: null };
const shown = () => JSON.parse(screen.getByTestId('settings-semester-probe').props.children);
function Probe() { const { semester } = useSemester(); return <Text testID="settings-semester-probe">{JSON.stringify(semester)}</Text>; }
async function open() {
  fetchMock.mockResolvedValue(current);
  render(<SemesterProvider><SettingsScreen /><Probe /></SemesterProvider>);
  await screen.findByTestId('settings-new-semester');
  // The provider derives currentWeek in an effect after the server semester loads.
  // Capture the baseline only after those updates have committed.
  await act(async () => {});
  const before = shown();
  fireEvent.press(screen.getByTestId('settings-new-semester'));
  return before;
}
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-09T12:00:00Z') });
  fetchMock.mockReset(); resetMock.mockReset(); mockReplace.mockClear();
});
afterEach(() => jest.useRealTimers());

test.each([
  ['2026-09-15T12:00:00Z', 3],
  ['2026-12-09T12:00:00Z', 12],
  ['2027-06-01T12:00:00Z', 12],
])('cancelling leaves server, settled state and navigation alone at %s', async (date, expectedWeek) => {
  jest.setSystemTime(new Date(date));
  const before = await open();
  expect(before.currentWeek).toBe(expectedWeek);
  expect(screen.getByTestId('new-semester-confirmation')).toBeTruthy();
  expect(resetMock).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('new-semester-cancel'));
  expect(screen.queryByTestId('new-semester-confirmation')).toBeNull();
  expect(resetMock).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(shown()).toEqual(before);
});

test('confirming from Settings waits for success then replaces Settings with the required date flow', async () => {
  let finish!: (semester: typeof empty) => void;
  resetMock.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const before = await open();
  fireEvent.press(screen.getByTestId('new-semester-confirm'));
  expect(resetMock).toHaveBeenCalledTimes(1);
  expect(shown()).toEqual(before);
  expect(mockReplace).not.toHaveBeenCalled();
  await act(async () => { finish(empty); });
  expect(shown()).toEqual(empty);
  expect(shown().semesterWeeks).toBe(12);
  expect(mockReplace).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/welcome', params: { newSemester: '1' } });
});

test('a failed Settings reset preserves data, stays on Settings and permits cancellation', async () => {
  resetMock.mockRejectedValue(new Error('Unavailable'));
  const before = await open();
  fireEvent.press(screen.getByTestId('new-semester-confirm'));
  await waitFor(() => expect(screen.getByTestId('new-semester-problem')).toBeTruthy());
  expect(shown()).toEqual(before);
  expect(mockReplace).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('new-semester-cancel'));
  expect(screen.queryByTestId('new-semester-confirmation')).toBeNull();
});
