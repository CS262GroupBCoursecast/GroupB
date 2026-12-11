import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import CalendarScreen from '../app/calendar';
import { addCalendarEvents, CalendarProposal, CalendarProposals, fetchCalendarEvents } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * #318: a Moodle import in two steps. Step 1 settles each Moodle course
 * once; step 2 shows the assignments grouped by course, with one Add all,
 * or every card to go through one by one. wallSemester has CS 262 (c1) and
 * MATH 251 (c2); its Midterm is in MATH 251, week 6.
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../lib/api', () => ({
  fetchCalendarChanges: jest.fn(async () => ({ changes: [], newEvents: 0 })),
  fetchCalendarEvents: jest.fn(),
  addCalendarEvents: jest.fn(),
  searchCatalog: jest.fn(async () => []),
  enrollInCourse: jest.fn(),
  createCourse: jest.fn(),
}));
const mockFetch = jest.mocked(fetchCalendarEvents);
const mockAdd = jest.mocked(addCalendarEvents);

jest.setTimeout(30000);

const event = (eventId: string, title: string, dueWeek: number, courseId: string | null, moodleCourse: string | null,
  alreadyInSemester = false): CalendarProposal => ({ eventId, title, dueWeek, courseId, moodleCourse, alreadyInSemester });

const threeCourses: CalendarProposals = {
  proposals: [
    event('e1', 'Lab 9', 3, 'c1', 'CS262-A FA26'),
    event('e2', 'Lab 10', 4, 'c1', 'CS262-A FA26'),
    event('e3', 'Sprint demo', 5, 'c1', 'CS262-A FA26'),
    event('e4', 'Midterm', 6, 'c2', 'MATH251-B FA26', true),
    event('e5', 'Problem set 5', 7, 'c2', 'MATH251-B FA26'),
    event('e6', 'Reading 1', 4, null, 'PHIL153-A FA26'),
    event('e7', 'Reading 2', 8, null, 'PHIL153-A FA26'),
    event('e8', 'Library workshop', 5, null, null),
  ],
  alreadyAdded: 0,
  outsideSemester: 0,
};

beforeEach(() => {
  mockFetch.mockReset();
  mockAdd.mockReset().mockResolvedValue([]);
});

async function open(result: CalendarProposals = threeCourses) {
  mockFetch.mockResolvedValue(result);
  render(<SemesterProvider initial={wallSemester}><CalendarScreen /></SemesterProvider>);
  await act(async () => {});
}

const card = (name: string) =>
  screen.getAllByTestId('course-choice').find((c) => within(c).queryByRole('header', { name }) !== null)!;
const status = (name: string) => within(card(name)).getByTestId('course-choice-status');
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
/** PHIL 153 goes in MATH 251, so every course has a choice. */
const settle = () => {
  press('Use another course for PHIL153-A FA26');
  press('Put PHIL153-A FA26 in MATH 251');
};
const next = () => fireEvent.press(screen.getByTestId('calendar-next'));
const addAll = async () => { await act(async () => { fireEvent.press(screen.getByTestId('calendar-add')); }); };

describe('step 1: courses first', () => {
  it('has one card per Moodle course, with its count and whether it needs a choice', async () => {
    await open();
    expect(screen.getByTestId('import-step')).toHaveTextContent('Step 1 of 2 · Courses');
    expect(screen.getByRole('header', { name: 'Which courses are these?' })).toBeTruthy();
    expect(screen.getAllByTestId('course-choice')).toHaveLength(4);
    expect(card('CS262-A FA26')).toHaveTextContent(/3 assignments/);
    expect(status('CS262-A FA26')).toHaveTextContent(/Matched$/);
    expect(status('PHIL153-A FA26')).toHaveTextContent('Choose');
    expect(card('PHIL153-A FA26')).toHaveTextContent(/not in your courses yet/);
    expect(screen.queryByTestId('draft-title-0')).toBeNull();
  });

  it('chooses the matched course for the student, as a selected choice', async () => {
    await open();
    const use = screen.getByRole('button', { name: 'Use CS 262 for CS262-A FA26' });
    expect(use.props.accessibilityState.selected).toBe(true);
  });

  it('offers to add a course the student does not have, under its own code', async () => {
    await open();
    expect(within(card('PHIL153-A FA26')).getByRole('button', { name: 'Add a course for PHIL153-A FA26' })).toHaveTextContent(/Add PHIL 153/);
  });

  it('starts an event with no course in Moodle as skipped', async () => {
    await open();
    expect(status('No course in Moodle')).toHaveTextContent(/Skipped$/);
    expect(card('No course in Moodle')).toHaveTextContent(/1 event: Library workshop/);
  });

  it('keeps Next off until every course has a choice, and says how many are left', async () => {
    await open();
    expect(screen.getByTestId('calendar-next')).toBeDisabled();
    expect(screen.getByTestId('calendar-undecided')).toHaveTextContent('1 course still needs a choice');
    settle();
    expect(status('PHIL153-A FA26')).toHaveTextContent(/Chosen$/);
    expect(screen.getByTestId('calendar-next')).toBeEnabled();
    expect(screen.queryByTestId('calendar-undecided')).toBeNull();
  });

  it('skips a course, and can take the skip back', async () => {
    await open();
    press('Skip PHIL153-A FA26 for this import');
    expect(status('PHIL153-A FA26')).toHaveTextContent(/Skipped$/);
    expect(screen.getByTestId('calendar-next')).toBeEnabled();
    press('Undo skip PHIL153-A FA26');
    expect(status('PHIL153-A FA26')).toHaveTextContent('Choose');
  });
});

describe('step 2: assignments by course', () => {
  it('groups the assignments under their course with a count, and lists what was skipped', async () => {
    await open();
    settle();
    next();
    expect(screen.getByTestId('import-step')).toHaveTextContent('Step 2 of 2 · Assignments');
    expect(screen.getByRole('header', { name: '7 assignments to add' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'CS 262, 3 assignments' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'MATH 251, 4 assignments, 1 to check' })).toBeTruthy();
    expect(screen.getByTestId('calendar-skipped-courses')).toHaveTextContent('Skipped: Library workshop');
  });

  it('keeps a course closed until it is opened, then shows its rows', async () => {
    await open();
    settle();
    next();
    expect(screen.queryByTestId('import-row-0')).toBeNull();
    press('CS 262, 3 assignments');
    expect(screen.getByTestId('draft-title-0').props.value).toBe('Lab 9');
    expect(screen.getByTestId('draft-week-0').props.value).toBe('3');
    expect(screen.getByRole('button', { name: 'CS 262, 3 assignments' }).props.accessibilityState.expanded).toBe(true);
  });

  it('waits to add all until a possible duplicate is settled, and says where it is', async () => {
    await open();
    settle();
    next();
    expect(screen.getByTestId('calendar-add')).toBeDisabled();
    expect(screen.getByTestId('calendar-to-check')).toHaveTextContent('1 assignment to check in MATH 251 first');
    press('MATH 251, 4 assignments, 1 to check');
    expect(screen.getByTestId('draft-duplicate-hint-3')).toHaveTextContent(
      'Already in your semester: Midterm, week 6 in MATH 251. Remove this one, or keep both if it is a different assignment.'
    );
    press('Keep both: Midterm');
    expect(screen.getByTestId('calendar-add')).toBeEnabled();
    expect(screen.getByTestId('calendar-add')).toHaveTextContent('Add all 7 assignments');
  });

  it('adds all of them in their courses, with any hours typed, and leaves out the skipped event', async () => {
    await open();
    settle();
    next();
    press('MATH 251, 4 assignments, 1 to check');
    press('Keep both: Midterm');
    press('CS 262, 3 assignments');
    fireEvent.changeText(screen.getByTestId('draft-hours-0'), '2');
    await addAll();
    const sent = mockAdd.mock.calls[0][0];
    expect(sent.map((task) => [task.eventId, task.courseId])).toEqual([
      ['e1', 'c1'], ['e2', 'c1'], ['e3', 'c1'], ['e4', 'c2'], ['e5', 'c2'], ['e6', 'c2'], ['e7', 'c2'],
    ]);
    expect(sent[0]).toMatchObject({ title: 'Lab 9', dueWeek: 3, estimatedHours: 2 });
    expect(mockAdd.mock.calls[0][2]).toEqual([]);
  });

  it('removing the duplicate sends it as skipped, so it is not offered again', async () => {
    await open();
    settle();
    next();
    press('MATH 251, 4 assignments, 1 to check');
    fireEvent.press(within(screen.getByTestId('import-group-MATH 251')).getAllByRole('button', { name: 'Remove Midterm' })[0]);
    await addAll();
    expect(mockAdd.mock.calls[0][0].map((task) => task.eventId)).not.toContain('e4');
    expect(mockAdd.mock.calls[0][2]).toEqual(['e4']);
  });

  it('can go through every assignment one by one, on the full cards', async () => {
    await open();
    settle();
    next();
    press('Review one by one');
    expect(screen.getByTestId('draft-title-0').props.value).toBe('Lab 9');
    expect(screen.getByTestId('draft-week-0').props.value).toBe('3');
    press('Back to the short list');
    expect(screen.queryByTestId('draft-title-0')).toBeNull();
  });

  it('goes back to the courses with every choice kept', async () => {
    await open();
    settle();
    next();
    press('Back to courses');
    expect(status('PHIL153-A FA26')).toHaveTextContent(/Chosen$/);
    expect(screen.getByTestId('calendar-next')).toBeEnabled();
  });
});

describe('a long import', () => {
  it('shows a few rows of an open course, and the rest on request', async () => {
    const many = Array.from({ length: 24 }, (_, i) => event(`m${i}`, `Quiz ${i + 1}`, (i % 15) + 1, 'c1', 'CS262-A FA26'));
    await open({ proposals: many, alreadyAdded: 0, outsideSemester: 0 });
    next();
    expect(screen.getByRole('header', { name: '24 assignments to add' })).toBeTruthy();
    press('CS 262, 24 assignments');
    expect(screen.getAllByTestId(/^import-row-\d+$/)).toHaveLength(6);
    press('Show 18 more');
    expect(screen.getAllByTestId(/^import-row-\d+$/)).toHaveLength(24);
  });
});

describe('hours in the compact rows', () => {
  it('names the unit beside every hours box, filled or empty, and keeps the label', async () => {
    await open();
    settle();
    next();
    press('CS 262, 3 assignments');
    fireEvent.changeText(screen.getByTestId('draft-hours-0'), '3');
    expect(screen.getByTestId('draft-hours-unit-0', { includeHiddenElements: true })).toHaveTextContent('h');
    expect(screen.getByTestId('draft-hours-unit-1', { includeHiddenElements: true })).toHaveTextContent('h');
    expect(screen.getByTestId('draft-hours-0').props.accessibilityLabel).toBe('Estimated hours of assignment 1');
  });
});
