import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import CalendarScreen from '../app/calendar';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';
import { addCalendarEvents, CalendarProposals, createCourse, enrollInCourse, fetchCalendarEvents, searchCatalog } from '../lib/api';

jest.mock('../lib/api', () => ({
  fetchCalendarEvents: jest.fn(), fetchCalendarChanges: jest.fn(async () => ({ changes: [], newEvents: 0 })),
  addCalendarEvents: jest.fn(), searchCatalog: jest.fn(), enrollInCourse: jest.fn(), createCourse: jest.fn(),
}));
const fetchEvents = jest.mocked(fetchCalendarEvents);
const search = jest.mocked(searchCatalog);
const enroll = jest.mocked(enrollInCourse);
const create = jest.mocked(createCourse);
const add = jest.mocked(addCalendarEvents);
const course = { id: 'c3', code: 'CS 336', name: 'Web Development', attendance: null };
const result: CalendarProposals = { proposals: [
  { eventId: 'e1', title: 'Lab 1', dueWeek: 3, courseId: null, moodleCourse: 'CS336-A FA26', alreadyInSemester: false },
  { eventId: 'e2', title: 'Lab 2', dueWeek: 4, courseId: null, moodleCourse: 'CS336-A FA26', alreadyInSemester: false },
  { eventId: 'e3', title: 'Team review', dueWeek: 5, courseId: 'c1', moodleCourse: 'CS262-A FA26', alreadyInSemester: false },
], alreadyAdded: 0, outsideSemester: 0 };
function Courses() { const { semester } = useSemester();return <Text testID="semester-courses">{semester.courses.map(c => c.id).join(',')}</Text>; }
async function open(data = result) {
  fetchEvents.mockResolvedValue(data);
  render(<SemesterProvider initial={wallSemester}><CalendarScreen /><Courses /></SemesterProvider>);
  await act(async () => {});
}
async function chooseCatalog() {
  fireEvent.press(screen.getByRole('button', { name: 'Add a course for CS336-A FA26' }));
  await act(async () => { jest.advanceTimersByTime(250); });
}
async function pressAdd() { await act(async () => { fireEvent.press(screen.getByTestId('calendar-add')); }); }
beforeEach(() => {
  jest.useFakeTimers();jest.clearAllMocks();search.mockResolvedValue([{ ...course, enrolled: false }]);
  enroll.mockResolvedValue(course);create.mockResolvedValue({ created: true, course });add.mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());

/** #318: the course choice is step 1; Next goes to the assignments. */
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const next = () => fireEvent.press(screen.getByTestId('calendar-next'));
const status = (name: string) => screen.getAllByTestId('course-choice-status')[
  screen.getAllByTestId('course-choice').findIndex((card) => within(card).queryByRole('header', { name }) !== null)];

describe('#263 Moodle course groups', () => {
  it('asks once for the two assignments, then places them together', async () => {
    await open();
    expect(screen.getAllByTestId('course-choice')).toHaveLength(2);
    expect(screen.getByText(/^2 assignments/)).toBeTruthy();
    press('Use another course for CS336-A FA26');
    expect(screen.getAllByRole('button', { name: 'Put CS336-A FA26 in CS 262' })).toHaveLength(1);
    press('Put CS336-A FA26 in CS 262');
    next();
    await pressAdd();
    expect(add).toHaveBeenCalledWith([
      expect.objectContaining({ eventId: 'e1', courseId: 'c1' }),
      expect.objectContaining({ eventId: 'e2', courseId: 'c1' }),
      expect.objectContaining({ eventId: 'e3', courseId: 'c1' }),
    ], [], []);
  });
  it('joins the catalog course in one tap and assigns all its events without importing them yet (#318)', async () => {
    await open();
    expect(search).toHaveBeenCalledWith('CS 336');
    fireEvent.press(screen.getByRole('button', { name: 'Join CS 336 for CS336-A FA26' }));
    await act(async () => {});
    expect(screen.getByTestId('course-choice-added')).toHaveTextContent(/CS 336 added to your semester.$/);
    expect(enroll).toHaveBeenCalledTimes(1);expect(enroll).toHaveBeenCalledWith('c3');
    expect(screen.getByTestId('semester-courses')).toHaveTextContent('c1,c2,c3');expect(add).not.toHaveBeenCalled();
    expect(status('CS336-A FA26')).toHaveTextContent(/Chosen$/);
    next();await pressAdd();
    expect(add.mock.calls[0][0].slice(0,2).map(t => t.courseId)).toEqual(['c3','c3']);
  });
  it('creates a missing course with the suggested code and chosen name', async () => {
    search.mockResolvedValue([]);await open();await chooseCatalog();
    fireEvent.press(screen.getByRole('button', { name: 'Create CS 336' }));
    expect(screen.getByLabelText('Course code').props.value).toBe('CS 336');
    fireEvent.changeText(screen.getByLabelText('Course name (optional)'), 'Web Development');
    fireEvent.press(screen.getByRole('button', { name: 'Save course' }));await act(async () => {});
    expect(create).toHaveBeenCalledWith({ code: 'CS 336', name: 'Web Development' });
    expect(enroll).not.toHaveBeenCalled();next();await pressAdd();expect(add.mock.calls[0][0][0].courseId).toBe('c3');
  });
  it('requires explicit Join after a duplicate-code create response', async () => {
    search.mockResolvedValue([]);
    create.mockResolvedValue({ created: false, course });await open();await chooseCatalog();
    fireEvent.press(screen.getByRole('button', { name: 'Create CS 336' }));
    fireEvent.changeText(screen.getByLabelText('Course name (optional)'), 'Web Development');
    fireEvent.press(screen.getByRole('button', { name: 'Save course' }));await act(async () => {});
    expect(screen.getByText('That code already exists. Join this course?')).toBeTruthy();
    expect(enroll).not.toHaveBeenCalled();expect(screen.getByTestId('semester-courses')).not.toHaveTextContent('c3');
    fireEvent.press(screen.getByRole('button', { name: 'Join CS 336' }));await act(async () => {});
    next();await pressAdd();expect(add.mock.calls[0][0][1].courseId).toBe('c3');
  });
  it('keeps both events unplaced when joining fails, and can retry', async () => {
    enroll.mockRejectedValueOnce(new Error('Could not join this course.'));
    await open();fireEvent.press(screen.getByRole('button', { name: 'Join CS 336 for CS336-A FA26' }));await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent('Could not join this course.');
    expect(screen.getByTestId('semester-courses')).not.toHaveTextContent('c3');
    expect(screen.getByTestId('calendar-next')).toBeDisabled();
    fireEvent.press(screen.getByRole('button', { name: 'Join CS 336 for CS336-A FA26' }));await act(async () => {});
    next();await pressAdd();expect(add.mock.calls[0][0][0].courseId).toBe('c3');
  });
  it('prevents duplicate joins, and going on, while the course is being saved', async () => {
    let resolve!: (value: typeof course) => void;enroll.mockReturnValue(new Promise(r => { resolve=r; }));
    await open();const join=screen.getByRole('button', { name: 'Join CS 336 for CS336-A FA26' });
    fireEvent.press(join);fireEvent.press(join);expect(enroll).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('calendar-next')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Skip CS336-A FA26 for this import' })).toBeDisabled();
    await act(async () => { resolve(course); });expect(screen.getByTestId('calendar-next')).toBeEnabled();
  });
  it('skips the whole Moodle course and imports only the other course', async () => {
    await open();press('Skip CS336-A FA26 for this import');
    expect(status('CS336-A FA26')).toHaveTextContent(/Skipped$/);
    next();
    expect(screen.getByTestId('calendar-skipped-courses')).toHaveTextContent('Skipped: CS336-A FA26');
    await pressAdd();expect(add).toHaveBeenCalledWith([expect.objectContaining({ eventId: 'e3', courseId: 'c1' })], [], []);
    expect(enroll).not.toHaveBeenCalled();expect(create).not.toHaveBeenCalled();
  });
  it('undoes a skip with edited drafts intact', async () => {
    await open();
    press('Use another course for CS336-A FA26');press('Put CS336-A FA26 in CS 262');next();
    press('CS 262, 3 assignments');fireEvent.changeText(screen.getByTestId('draft-hours-0'), '3');
    press('Back to courses');
    press('Skip CS336-A FA26 for this import');press('Undo skip CS336-A FA26');
    expect(status('CS336-A FA26')).toHaveTextContent(/Chosen$/);
    next();
    expect(screen.getByTestId('draft-hours-0').props.value).toBe('3');
  });
  it('keeps unnamed events independent', async () => {
    await open({ ...result, proposals: result.proposals.slice(0,2).map(p => ({ ...p, moodleCourse: null })) });
    expect(screen.getAllByTestId('course-choice')).toHaveLength(2);
    press('Undo skip Lab 1');press('Choose a course for Lab 1');press('Put Lab 1 in CS 262');
    next();await pressAdd();
    expect(add).toHaveBeenCalledWith([expect.objectContaining({ eventId: 'e1', courseId: 'c1' })], [], []);
  });
  it('requires a single choice for conflicting server matches in one Moodle group', async () => {
    await open({ ...result, proposals: result.proposals.slice(0,2).map((p,i) => ({ ...p, courseId: i ? 'c2':'c1' })) });
    expect(status('CS336-A FA26')).toHaveTextContent(/Choose$/);
    expect(screen.getByTestId('calendar-next')).toBeDisabled();
    press('Use another course for CS336-A FA26');press('Put CS336-A FA26 in MATH 251');next();await pressAdd();
    expect(add.mock.calls[0][0].map(t => t.courseId)).toEqual(['c2','c2']);
  });
  it('rechecks duplicates when changing the course for a group', async () => {
    await open({ ...result, proposals: [{ ...result.proposals[0], title:'Midterm',dueWeek:6 }] });
    press('Use another course for CS336-A FA26');press('Put CS336-A FA26 in MATH 251');next();
    press('MATH 251, 1 assignment, 1 to check');
    expect(screen.getByTestId('draft-duplicate-hint-0')).toHaveTextContent(/^Already in your semester: Midterm, week 6 in MATH 251./);
  });
});
