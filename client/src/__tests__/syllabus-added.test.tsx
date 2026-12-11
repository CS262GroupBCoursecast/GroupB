import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import SyllabusScreen from '../app/syllabus';
import { addTasks, getAiStatus } from '../lib/api';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('../lib/api', () => ({ ...jest.requireActual('../lib/api'), addTasks: jest.fn(), getAiStatus: jest.fn() }));
const addMock = jest.mocked(addTasks);
const semester = { ...wallSemester, courses: [{ id: 'cs336', code: 'CS 336', name: 'Web Development', attendance: null }], tasks: [] };
const saved = [{ id: 'cs336-syl-1', courseId: 'cs336', title: 'Lab report', dueWeek: 4, estimatedHours: 3, done: false }];
function Probe() { const { semester } = useSemester(); return <Text testID="saved-task-count">{semester.tasks.length}</Text>; }
async function open() {
  render(<SemesterProvider initial={semester}><SyllabusScreen /><Probe /></SemesterProvider>);
  await act(async () => {});
}
async function find(text = 'Week 4: Lab report (3 hours)') {
  fireEvent.changeText(screen.getByTestId('syllabus-input'), text);
  await act(async () => { fireEvent.press(screen.getByTestId('syllabus-find')); });
}
async function add() { await act(async () => { fireEvent.press(screen.getByTestId('syllabus-add')); }); }
beforeEach(() => { addMock.mockReset(); addMock.mockResolvedValue(saved); jest.mocked(getAiStatus).mockResolvedValue(false); mockReplace.mockClear(); });

test('successful addition replaces the form with a prominent count, course and next steps', async () => {
  await open(); await find(); await add();
  expect(screen.getByTestId('syllabus-success')).toBeTruthy();
  expect(screen.getByRole('header', { name: '1 assignment added' })).toBeTruthy();
  expect(screen.getByTestId('syllabus-added-location')).toHaveTextContent('To CS 336, in week 4.');
  expect(screen.queryByTestId('syllabus-input')).toBeNull();
  expect(screen.queryByTestId('syllabus-find')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByTestId('saved-task-count')).toHaveTextContent('1');
  expect(screen.getByRole('button', { name: 'See it on Forecast' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Add another syllabus' })).toBeTruthy();
});

test('the success count is the number actually saved, with plural wording', async () => {
  addMock.mockResolvedValue([{ ...saved[0], id: 'cs336-syl-2', title: 'Final project', dueWeek: 15 }, ...saved]);
  await open(); await find('Week 4: Lab report (3 hours)\nWeek 15: Final project (6 hours)'); await add();
  expect(screen.getByRole('header', { name: '2 assignments added' })).toBeTruthy();
  expect(screen.getByTestId('syllabus-added-location')).toHaveTextContent('To CS 336, in weeks 4 to 15.');
  expect(screen.getByRole('button', { name: 'See them on Forecast' })).toBeTruthy();
});

test('the Forecast action navigates to the saved semester without adding again', async () => {
  await open(); await find(); await add();
  fireEvent.press(screen.getByRole('button', { name: 'See it on Forecast' }));
  expect(mockReplace).toHaveBeenCalledWith('/');
  expect(addMock).toHaveBeenCalledTimes(1);
});

test('adding another syllabus clears success, delays the empty-input error, and keeps duplicate hints', async () => {
  await open(); await find(); await add();
  fireEvent.press(screen.getByRole('button', { name: 'Add another syllabus' }));
  expect(screen.queryByTestId('syllabus-success')).toBeNull();
  expect(screen.getByTestId('syllabus-input')).toHaveProp('value', '');
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.press(screen.getByTestId('syllabus-find'));
  expect(screen.getByRole('alert')).toHaveTextContent('Paste your syllabus or choose a PDF first.');
  await find();
  expect(screen.getByTestId('draft-duplicate-hint-0')).toHaveTextContent('Already in your semester: Lab report, week 4 in CS 336. Remove this one, or keep both if it is a different assignment.');
  expect(addMock).toHaveBeenCalledTimes(1);
});

test('a rejected add leaves the review available and never claims success', async () => {
  addMock.mockRejectedValue(new Error('Could not save assignments'));
  await open(); await find(); await add();
  expect(screen.queryByTestId('syllabus-success')).toBeNull();
  expect(screen.getByTestId('syllabus-status')).toHaveTextContent('Could not save assignments');
  expect(screen.getByTestId('syllabus-add')).toBeEnabled();
  expect(screen.getByTestId('saved-task-count')).toHaveTextContent('0');
});

test('keeps the moving add indicator until the save completes', async () => {
  let finish!: (tasks: typeof saved) => void;
  addMock.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await open(); await find();
  fireEvent.press(screen.getByTestId('syllabus-add'));
  expect(screen.getByTestId('syllabus-add')).toHaveTextContent('Adding…');
  expect(screen.getByTestId('syllabus-add')).toBeDisabled();
  expect(screen.queryByTestId('syllabus-success')).toBeNull();
  await act(async () => { finish(saved); });
  expect(screen.getByTestId('syllabus-success')).toBeTruthy();
});


test('multiple assignments saved in one week use the single-week location line', async () => {
  addMock.mockResolvedValue([{ ...saved[0], dueWeek: 7 }, { ...saved[0], id: 'another', title: 'Demo', dueWeek: 7 }]);
  await open(); await find('Week 7: Lab report (3 hours)\nWeek 7: Demo (2 hours)'); await add();
  expect(screen.getByRole('header', { name: '2 assignments added' })).toBeTruthy();
  expect(screen.getByTestId('syllabus-added-location')).toHaveTextContent('To CS 336, in week 7.');
});
