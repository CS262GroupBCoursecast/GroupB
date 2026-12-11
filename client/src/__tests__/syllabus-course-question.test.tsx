import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import SyllabusScreen from '../app/syllabus';
import { addTasks, enrollInCourse, searchCatalog } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * #318, from usability test 2: a CS 262 syllabus went into CS 336 with no
 * warning. A syllabus that names another course now asks which course it is
 * for (use it, keep the chosen one, or add it) before its assignments are
 * shown. wallSemester has CS 262 (c1, chosen first) and MATH 251 (c2).
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }) }));
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  getAiStatus: jest.fn(async () => ({ available: false })),
  addTasks: jest.fn(async () => []),
  searchCatalog: jest.fn(),
  enrollInCourse: jest.fn(),
  createCourse: jest.fn(),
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

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('a syllabus for a course the student has not added', () => {
  const text = 'CS 336 Web Development\nCS 336, Fall 2026\nWeek 4: Lab report (3 hours)';

  it('asks which course it is for, before showing its assignments', async () => {
    await findIn(text);
    expect(screen.getByRole('header', { name: 'Which course is this syllabus for?' })).toBeTruthy();
    expect(screen.getByTestId('syllabus-course-question')).toHaveTextContent(/It names CS 336, but CS 262 is chosen\./);
    expect(screen.getByRole('button', { name: /Add CS 336/ })).toBeTruthy();
    expect(screen.queryByTestId('draft-title-0')).toBeNull();
    expect(screen.queryByTestId('syllabus-add')).toBeNull();
  });

  it('keeps the chosen course when asked to, and then shows the assignments', async () => {
    await findIn(text);
    press('Keep CS 262');
    expect(screen.queryByTestId('syllabus-course-question')).toBeNull();
    expect(screen.getByTestId('draft-title-0').props.value).toBe('Lab report');
    await act(async () => { fireEvent.press(screen.getByTestId('syllabus-add')); });
    expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ courseId: 'c1', title: 'Lab report' })]);
  });

  it('adds the named course from the catalog, and puts the assignments in it', async () => {
    jest.useFakeTimers();
    try {
      await findIn(text);
      press('Add CS 336');
      await act(async () => { jest.advanceTimersByTime(250); });
      expect(mockSearch).toHaveBeenCalledWith('CS 336');
      await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Join CS 336' })); });
      expect(screen.queryByTestId('syllabus-course-question')).toBeNull();
      expect(screen.getByLabelText('Choose CS 336').props.accessibilityState.selected).toBe(true);
      await act(async () => { fireEvent.press(screen.getByTestId('syllabus-add')); });
      expect(mockAdd).toHaveBeenCalledWith([expect.objectContaining({ courseId: 'c3', title: 'Lab report' })]);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("a syllabus for another of the student's courses", () => {
  it('uses that course, keeping the assignments found', async () => {
    await findIn('MATH 251 Linear Algebra\nWeek 4: Quiz 2 (1 hour)');
    press('Use MATH 251');
    expect(screen.getByLabelText('Choose MATH 251').props.accessibilityState.selected).toBe(true);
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
