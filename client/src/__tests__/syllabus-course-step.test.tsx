import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Syllabus from '../app/syllabus';
import { addTasks, createCourse, enrollInCourse, getAiStatus, searchCatalog } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack, push: mockPush }) }));
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  addTasks: jest.fn(), createCourse: jest.fn(), enrollInCourse: jest.fn(),
  getAiStatus: jest.fn(), searchCatalog: jest.fn(),
}));
const empty = { ...wallSemester, courses: [], tasks: [] };
const course = { id: 'cs336', code: 'CS 336', name: 'Web Development', attendance: null };
const saved = { id: 'lab', courseId: course.id, title: 'Lab report', dueWeek: 4, estimatedHours: 3, done: false };
function open() { render(<SemesterProvider initial={empty}><Syllabus /></SemesterProvider>); }
async function search(query = 'CS 336') {
  fireEvent.changeText(screen.getByLabelText('Search courses'), query);
  await act(async () => { jest.advanceTimersByTime(250); });
}
async function press(label: string) {
  await act(async () => { fireEvent.press(screen.getByRole('button', { name: label })); });
}
async function importSyllabus() {
  fireEvent.changeText(screen.getByTestId('syllabus-input'), 'Week 4: Lab report (3 hours)');
  await act(async () => { fireEvent.press(screen.getByTestId('syllabus-find')); });
  await act(async () => { fireEvent.press(screen.getByTestId('syllabus-add')); });
  expect(addTasks).toHaveBeenCalledWith([{ courseId: course.id, title: 'Lab report', dueWeek: 4, estimatedHours: 3 }]);
}
beforeEach(() => {
  jest.useFakeTimers(); jest.clearAllMocks();
  delete process.env.EXPO_PUBLIC_USE_FIXTURE;
  jest.mocked(searchCatalog).mockReset().mockResolvedValue([{ ...course, enrolled: false }]);
  jest.mocked(enrollInCourse).mockReset().mockResolvedValue(course);
  jest.mocked(createCourse).mockReset().mockResolvedValue({ created: true, course });
  jest.mocked(getAiStatus).mockResolvedValue(false);
  jest.mocked(addTasks).mockReset().mockResolvedValue([saved]);
});
afterEach(() => { jest.useRealTimers(); delete process.env.EXPO_PUBLIC_USE_FIXTURE; });

test('an empty syllabus screen starts with inline course search and explains what comes next', () => {
  open();
  expect(screen.getByRole('header', { name: 'First, add your course' })).toBeTruthy();
  expect(screen.getByText('Find or create the course here. Then add its syllabus.')).toBeTruthy();
  expect(screen.getByLabelText('Search courses')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Create a new course' })).toBeTruthy();
  expect(screen.queryByTestId('syllabus-input')).toBeNull();
  expect(searchCatalog).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
});

test('joining a course continues straight into its syllabus and saves assignments to it', async () => {
  open(); await search(); await press('Join CS 336');
  expect(enrollInCourse).toHaveBeenCalledWith(course.id);
  expect(screen.queryByLabelText('Search courses')).toBeNull();
  expect(screen.getByRole('button', { name: 'Choose CS 336' })).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled(); expect(mockPush).not.toHaveBeenCalled();
  await importSyllabus();
});

test('creating a course continues straight into its syllabus', async () => {
  jest.mocked(searchCatalog).mockResolvedValue([]);
  open(); await search(); await press('Create a new course');
  fireEvent.changeText(screen.getByLabelText('Course name (optional)'), 'Web Development');
  await press('Save course');
  expect(createCourse).toHaveBeenCalledWith({ code: 'CS 336', name: 'Web Development' });
  expect(screen.getByRole('button', { name: 'Choose CS 336' })).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
  await importSyllabus();
});

test('a failed join stays on the course step and allows a successful retry', async () => {
  jest.mocked(enrollInCourse).mockRejectedValueOnce(new Error('Could not join. Try again.'));
  open(); await search(); await press('Join CS 336');
  expect(screen.getByRole('alert')).toHaveTextContent('Could not join. Try again.');
  expect(screen.queryByTestId('syllabus-input')).toBeNull();
  expect(screen.getByRole('button', { name: 'Join CS 336' })).toBeEnabled();
  await press('Join CS 336');
  expect(screen.getByTestId('syllabus-input')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a course code conflict offers Join and continues only after joining', async () => {
  jest.mocked(searchCatalog).mockResolvedValue([]);
  jest.mocked(createCourse).mockResolvedValue({ created: false, course });
  open(); await search(); await press('Create a new course');
  fireEvent.changeText(screen.getByLabelText('Course name (optional)'), 'Web Development');
  await press('Save course');
  expect(screen.getByText('That code already exists. Join this course?')).toBeTruthy();
  expect(screen.queryByTestId('syllabus-input')).toBeNull();
  await press('Join CS 336');
  expect(screen.getByRole('button', { name: 'Choose CS 336' })).toBeTruthy();
  expect(enrollInCourse).toHaveBeenCalledTimes(1);
});

test('a pending join cannot be sent twice or expose the syllabus early', async () => {
  let finish!: (value: typeof course) => void;
  jest.mocked(enrollInCourse).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  open(); await search(); await press('Join CS 336');
  expect(screen.getByRole('button', { name: 'Join CS 336' })).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('Saving course...');
  await press('Join CS 336');
  expect(enrollInCourse).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('syllabus-input')).toBeNull();
  await act(async () => { finish(course); });
  expect(screen.getByTestId('syllabus-input')).toBeTruthy();
});

test('fixture mode still has no course search or server actions', () => {
  process.env.EXPO_PUBLIC_USE_FIXTURE = '1'; open();
  expect(screen.queryByLabelText('Search courses')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Create a new course' })).toBeNull();
  expect(searchCatalog).not.toHaveBeenCalled();
  expect(enrollInCourse).not.toHaveBeenCalled();
});
