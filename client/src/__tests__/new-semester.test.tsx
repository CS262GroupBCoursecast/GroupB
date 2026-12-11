import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Text } from 'react-native';
import { NewSemesterConfirmation } from '../components/NewSemesterConfirmation';
import { fetchSemester, startNewSemester } from '../lib/api';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

jest.mock('../lib/api', () => ({ ...jest.requireActual('../lib/api'), fetchSemester: jest.fn(), startNewSemester: jest.fn() }));
const shown = () => JSON.parse(screen.getByTestId('current-semester').props.children);
const fetchMock = jest.mocked(fetchSemester), resetMock = jest.mocked(startNewSemester);
const current = { ...wallSemester, weeklyCapacity: 23, semesterWeeks: 12, semesterStartDate: '2026-09-01', weekHours: [{ week: 4, hours: 6 }] };
const empty = { ...current, courses: [], tasks: [], weekHours: [], semesterStartDate: null };
function Probe() { const { semester } = useSemester(); return <Text testID="current-semester">{JSON.stringify(semester)}</Text>; }
async function open() {
  fetchMock.mockResolvedValue(current);
  const onComplete = jest.fn(), onCancel = jest.fn();
  render(<SemesterProvider><Probe /><NewSemesterConfirmation onComplete={onComplete} onCancel={onCancel} /></SemesterProvider>);
  await screen.findByTestId('new-semester-confirm');
  await act(async () => {});
  return { onComplete, onCancel, before: shown() };
}
beforeEach(() => { fetchMock.mockReset(); resetMock.mockReset(); });

test('explains removals and retained settings before confirmation; cancel makes no reset request', async () => {
  const { onCancel, onComplete, before } = await open();
  expect(screen.getByRole('header', { name: 'Clear your current semester?' })).toBeTruthy();
  const removed = within(screen.getByLabelText('Removed'));
  expect(removed.getAllByRole('listitem').map((item) => item.props.children)).toEqual([
    'Courses', 'Assignments', 'Hours for single weeks', 'Check-ins', 'Moodle imports and skipped events', 'Start date',
  ]);
  const kept = within(screen.getByLabelText('Kept'));
  expect(kept.getAllByRole('listitem').map((item) => item.props.children)).toEqual([
    'Your account', 'Hours a week', 'Semester length', 'Moodle link', 'Shared course catalog',
  ]);
  expect(screen.getByText("This can't be undone.")).toBeTruthy();
  expect(resetMock).not.toHaveBeenCalled();
  fireEvent.press(screen.getByTestId('new-semester-cancel'));
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onComplete).not.toHaveBeenCalled();
  expect(resetMock).not.toHaveBeenCalled();
  expect(shown()).toEqual(before);
});

test('only replaces state and navigates after the confirmed reset succeeds', async () => {
  let finish!: (semester: typeof empty) => void;
  resetMock.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const { onComplete, before } = await open();
  fireEvent.press(screen.getByTestId('new-semester-confirm'));
  fireEvent.press(screen.getByTestId('new-semester-confirm'));
  expect(resetMock).toHaveBeenCalledTimes(1);
  expect(onComplete).not.toHaveBeenCalled();
  expect(screen.getByTestId('new-semester-cancel')).toBeDisabled();
  expect(shown()).toEqual(before);
  await act(async () => { finish(empty); });
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(JSON.parse(screen.getByTestId('current-semester').props.children)).toEqual(empty);
});

test('a failed reset keeps all current data, stays on the confirmation and permits retry or cancel', async () => {
  resetMock.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(empty);
  const { onComplete, onCancel, before } = await open();
  fireEvent.press(screen.getByTestId('new-semester-confirm'));
  await waitFor(() => expect(screen.getByTestId('new-semester-problem')).toHaveTextContent(/Could not start/));
  expect(shown()).toEqual(before);
  expect(onComplete).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
  expect(screen.getByTestId('new-semester-cancel')).not.toBeDisabled();
  fireEvent.press(screen.getByTestId('new-semester-confirm'));
  await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
  expect(resetMock).toHaveBeenCalledTimes(2);
});
