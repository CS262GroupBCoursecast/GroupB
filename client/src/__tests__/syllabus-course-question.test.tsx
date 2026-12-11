import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import SyllabusScreen from '../app/syllabus';
import { addTasks, enrollInCourse, fetchSemester, leaveCourse, searchCatalog } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * #318, from usability test 2: a CS 262 syllabus went into CS 336 with no
 * warning. A syllabus that names another course now asks which course it is
 * for, first, before the review banner, the count and the assignments. The
 * answer is one tap: Use a course the student has, Join one the catalog has
 * exactly, Add one it does not (the catalog search), or Keep the chosen one;
 * then it is confirmed above the list. wallSemester has CS 262 (c1, chosen
 * first) and MATH 251 (c2).
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  getAiStatus: jest.fn(async () => ({ available: false })),
  addTasks: jest.fn(async () => []),
  searchCatalog: jest.fn(),
  enrollInCourse: jest.fn(),
  createCourse: jest.fn(),
  fetchSemester: jest.fn(),
  leaveCourse: jest.fn(),
}));
const mockAdd = jest.mocked(addTasks);
const mockSearch = jest.mocked(searchCatalog);
const mockEnroll = jest.mocked(enrollInCourse);

jest.setTimeout(30000);

const webDev = { id: 'c3', code: 'CS 336', name: 'Web Development', attendance: null };

beforeEach(() => {
  mockAdd.mockClear();
  mockSearch.mockReset().mockResolvedValue([{ ...webDev, enrolled: false }]);
  mockEnroll.mockReset().mockResolvedValue(webDev);
});

async function findIn(text: string) {
  render(<SemesterProvider initial={wallSemester}><SyllabusScreen /></SemesterProvider>);
  await act(async () => {});
  fireEvent.changeText(screen.getByTestId('syllabus-input'), text);
  await act(async () => { fireEvent.press(screen.getByTestId('syllabus-find')); });
}

const press = async (name: string) => { await act(async () => { fireEvent.press(screen.getByRole('button', { name })); }); };

describe('a syllabus for a course the student has not added', () => {
  const text = 'CS 336 Web Development\nCS 336, Fall 2026\nWeek 4: Lab report (3 hours)';

  it('asks which course it is for first, holding back the banner, the count and the assignments', async () => {
    await findIn(text);
    expect(screen.getByRole('header', { name: 'Which course is this syllabus for?' })).toBeTruthy();
    expect(screen.getByTestId('syllabus-course-question')).toHaveTextContent(/It names CS 336, but CS 262 is chosen\./);
    expect(screen.queryByTestId('syllabus-review-banner')).toBeNull();
    expect(screen.queryByText(/FOUND/)).toBeNull();
    expect(screen.queryByTestId('draft-title-0')).toBeNull();
    expect(screen.queryByTestId('syllabus-add')).toBeNull();
  });

  it('joins the course in one tap when the catalog has it, and says so above the list', async () => {
    await findIn(text);
    await press('Join CS 336');
    expect(mockEnroll).toHaveBeenCalledWith('c3');
    expect(screen.getByTestId('syllabus-course-answer')).toHaveTextContent('CS 336 added to your semester.');
    expect(screen.getByLabelText('Choose CS 336').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('syllabus-review-banner')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByTestId('syllabus-add')); });
    expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ courseId: 'c3', title: 'Lab report' })]);
  });

  it('opens the catalog search, filled in, when the catalog does not have it', async () => {
    mockSearch.mockResolvedValue([]);
    await findIn(text);
    await press('Add CS 336');
    expect(screen.getByDisplayValue('CS 336')).toBeTruthy();
    expect(mockEnroll).not.toHaveBeenCalled();
  });

  it('keeps the chosen course when asked to, and then shows the assignments', async () => {
    await findIn(text);
    await press('Keep CS 262');
    expect(screen.queryByTestId('syllabus-course-question')).toBeNull();
    expect(screen.getByTestId('syllabus-course-answer')).toHaveTextContent('These assignments go in CS 262.');
    expect(screen.getByTestId('draft-title-0').props.value).toBe('Lab report');
    await act(async () => { fireEvent.press(screen.getByTestId('syllabus-add')); });
    expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ courseId: 'c1', title: 'Lab report' })]);
  });
});

describe("a syllabus for another of the student's courses", () => {
  it('uses that course, keeping the assignments found', async () => {
    await findIn('MATH 251 Linear Algebra\nWeek 4: Quiz 2 (1 hour)');
    await press('Use MATH 251');
    expect(screen.getByLabelText('Choose MATH 251').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('syllabus-course-answer')).toHaveTextContent('These assignments go in MATH 251.');
    expect(screen.getByTestId('draft-title-0').props.value).toBe('Quiz 2');
    await act(async () => { fireEvent.press(screen.getByTestId('syllabus-add')); });
    expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ courseId: 'c2', title: 'Quiz 2' })]);
  });
});

it('asks nothing when the syllabus names the chosen course', async () => {
  await findIn('CS 262 Software Engineering\nPrerequisite: CS 108\nWeek 4: Lab report');
  expect(screen.queryByTestId('syllabus-course-question')).toBeNull();
  expect(screen.getByTestId('draft-title-0').props.value).toBe('Lab report');
});

it('shows the assignments as compact rows, with the full cards one by one', async () => {
  await findIn('Week 4: Lab report (3 hours)\nWeek 6: Essay (2 hours)');
  expect(screen.getByTestId('import-row-0')).toBeTruthy();
  expect(screen.getByTestId('draft-hours-0').props.value).toBe('3');
  await press('Review one by one');
  expect(screen.queryByTestId('import-row-0')).toBeNull();
  expect(screen.getByTestId('draft-title-1').props.value).toBe('Essay');
});

describe('removing a course joined by mistake (usability test 2)', () => {
  // The student joined CS 336 first, then pasted a CS 262 syllabus.
  const cs336 = { id: 'c9', code: 'CS 336', name: 'Web Development', attendance: null };
  const cs262 = { id: 'c1', code: 'CS 262', name: 'Software Engineering', attendance: null };
  const text = 'CS 262 Software Engineering\nCS 262, Fall 2026\nWeek 4: Lab report (3 hours)';
  const mockFetchSemester = jest.mocked(fetchSemester);
  const mockLeave = jest.mocked(leaveCourse);

  async function fromServer(tasks = wallSemester.tasks.filter(() => false)) {
    mockFetchSemester.mockResolvedValue({ ...wallSemester, courses: [cs336], tasks });
    mockSearch.mockImplementation(async (q: string) => (q === 'CS 262' ? [{ ...cs262, enrolled: false }] : []));
    mockEnroll.mockResolvedValue(cs262);
    render(<SemesterProvider><SyllabusScreen /></SemesterProvider>);
    await act(async () => {});
    fireEvent.changeText(screen.getByTestId('syllabus-input'), text);
    await act(async () => { fireEvent.press(screen.getByTestId('syllabus-find')); });
  }

  beforeEach(() => { mockLeave.mockReset().mockResolvedValue([]); });

  it('offers to remove the empty course after joining the named one', async () => {
    await fromServer();
    await press('Join CS 262');
    expect(screen.getByTestId('syllabus-course-answer')).toHaveTextContent('CS 262 added to your semester.');
    expect(screen.getByRole('button', { name: 'Remove CS 336 from your semester' })).toBeTruthy();
    expect(screen.getByText('It has no assignments yet.')).toBeTruthy();
  });

  it('removes it in one tap, takes it off the course choices, and says so', async () => {
    await fromServer();
    await press('Join CS 262');
    await press('Remove CS 336 from your semester');
    expect(mockLeave).toHaveBeenCalledWith('c9');
    expect(screen.queryByLabelText('Choose CS 336')).toBeNull();
    expect(screen.getByTestId('syllabus-left-note')).toHaveTextContent('CS 336 removed.');
    expect(screen.queryByRole('button', { name: 'Remove CS 336 from your semester' })).toBeNull();
  });

  it('never offers it when that course has assignments', async () => {
    await fromServer([{ id: 't1', courseId: 'c9', title: 'Lab 1', dueWeek: 2, estimatedHours: 2, done: false }]);
    await press('Join CS 262');
    expect(screen.queryByRole('button', { name: 'Remove CS 336 from your semester' })).toBeNull();
  });

  it('does not offer it when the student keeps the chosen course', async () => {
    await fromServer();
    await press('Keep CS 336');
    expect(screen.queryByRole('button', { name: /^Remove CS 336/ })).toBeNull();
  });

  it('keeps the course, and says so, when it cannot be removed', async () => {
    mockLeave.mockRejectedValue(new Error('The server answered 500'));
    await fromServer();
    await press('Join CS 262');
    await press('Remove CS 336 from your semester');
    expect(screen.getByTestId('syllabus-left-note')).toHaveTextContent('Could not remove CS 336. It is still in your semester.');
    expect(screen.getByLabelText('Choose CS 336')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove CS 336 from your semester' })).toBeTruthy();
  });
});
