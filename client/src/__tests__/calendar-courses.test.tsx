import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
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

describe('#263 Moodle course groups', () => {
  it('asks once for the two assignments, then places them together', async () => {
    await open();
    expect(screen.getAllByRole('button', { name: 'Put CS336-A FA26 in CS 262' })).toHaveLength(1);
    fireEvent.press(screen.getByRole('button', { name: 'Put CS336-A FA26 in CS 262' }));
    await pressAdd();
    expect(add).toHaveBeenCalledWith([
      expect.objectContaining({ eventId: 'e1', courseId: 'c1' }),
      expect.objectContaining({ eventId: 'e2', courseId: 'c1' }),
      expect.objectContaining({ eventId: 'e3', courseId: 'c1' }),
    ], [], []);
  });
  it('joins the catalog course and assigns all its events without importing them yet', async () => {
    await open();await chooseCatalog();
    expect(search).toHaveBeenCalledWith('CS 336');
    fireEvent.press(await screen.findByRole('button', { name: 'Join CS 336' }));
    await act(async () => {});
    expect(enroll).toHaveBeenCalledTimes(1);expect(enroll).toHaveBeenCalledWith('c3');
    expect(screen.getByTestId('semester-courses')).toHaveTextContent('c1,c2,c3');expect(add).not.toHaveBeenCalled();
    await pressAdd();
    expect(add.mock.calls[0][0].slice(0,2).map(t => t.courseId)).toEqual(['c3','c3']);
  });
  it('creates a missing course with the suggested code and chosen name', async () => {
    search.mockResolvedValue([]);await open();await chooseCatalog();
    fireEvent.press(screen.getByRole('button', { name: 'Create a new course' }));
    expect(screen.getByLabelText('Course code').props.value).toBe('CS 336');
    fireEvent.changeText(screen.getByLabelText('Course name (optional)'), 'Web Development');
    fireEvent.press(screen.getByRole('button', { name: 'Save course' }));await act(async () => {});
    expect(create).toHaveBeenCalledWith({ code: 'CS 336', name: 'Web Development' });
    expect(enroll).not.toHaveBeenCalled();await pressAdd();expect(add.mock.calls[0][0][0].courseId).toBe('c3');
  });
  it('requires explicit Join after a duplicate-code create response', async () => {
    search.mockResolvedValue([]);
    create.mockResolvedValue({ created: false, course });await open();await chooseCatalog();
    fireEvent.press(screen.getByRole('button', { name: 'Create a new course' }));
    fireEvent.changeText(screen.getByLabelText('Course name (optional)'), 'Web Development');
    fireEvent.press(screen.getByRole('button', { name: 'Save course' }));await act(async () => {});
    expect(screen.getByText('That code already exists. Join this course?')).toBeTruthy();
    expect(enroll).not.toHaveBeenCalled();expect(screen.getByTestId('semester-courses')).not.toHaveTextContent('c3');
    fireEvent.press(screen.getByRole('button', { name: 'Join CS 336' }));await act(async () => {});
    await pressAdd();expect(add.mock.calls[0][0][1].courseId).toBe('c3');
  });
  it('keeps both events unplaced when joining fails, and can retry', async () => {
    enroll.mockRejectedValueOnce(new Error('Could not join this course.'));
    await open();await chooseCatalog();fireEvent.press(screen.getByRole('button', { name: 'Join CS 336' }));await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent('Could not join this course.');
    expect(screen.getByTestId('semester-courses')).not.toHaveTextContent('c3');
    fireEvent.press(screen.getByRole('button', { name: 'Join CS 336' }));await act(async () => {});
    await pressAdd();expect(add.mock.calls[0][0][0].courseId).toBe('c3');
  });
  it('prevents duplicate joins and import while the course is being saved', async () => {
    let resolve!: (value: typeof course) => void;enroll.mockReturnValue(new Promise(r => { resolve=r; }));
    await open();await chooseCatalog();const join=screen.getByRole('button', { name: 'Join CS 336' });
    fireEvent.press(join);fireEvent.press(join);expect(enroll).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('calendar-add')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove Lab 1' })).toBeDisabled();
    await act(async () => { resolve(course); });expect(screen.getByTestId('calendar-add')).toBeEnabled();
  });
  it('skips the whole Moodle course and imports only the other course', async () => {
    await open();fireEvent.press(screen.getByRole('button', { name: 'Skip CS336-A FA26 for this import' }));
    expect(screen.queryByDisplayValue('Lab 1')).toBeNull();expect(screen.queryByDisplayValue('Lab 2')).toBeNull();
    expect(screen.getByText('Skipped CS336-A FA26 for this import.')).toBeTruthy();
    await pressAdd();expect(add).toHaveBeenCalledWith([expect.objectContaining({ eventId: 'e3', courseId: 'c1' })], [], []);
    expect(enroll).not.toHaveBeenCalled();expect(create).not.toHaveBeenCalled();
  });
  it('undoes a skip with edited drafts intact', async () => {
    await open();fireEvent.changeText(screen.getByTestId('draft-hours-0'), '3');
    fireEvent.press(screen.getByRole('button', { name: 'Skip CS336-A FA26 for this import' }));
    fireEvent.press(screen.getByRole('button', { name: 'Undo skip CS336-A FA26' }));
    expect(screen.getByDisplayValue('Lab 1')).toBeTruthy();expect(screen.getByTestId('draft-hours-0').props.value).toBe('3');
    expect(screen.getAllByRole('button', { name: 'Put CS336-A FA26 in CS 262' })).toHaveLength(1);
  });
  it('keeps unnamed events independent', async () => {
    await open({ ...result, proposals: result.proposals.slice(0,2).map(p => ({ ...p, moodleCourse: null })) });
    fireEvent.press(screen.getByRole('button', { name: 'Put Lab 1 in CS 262' }));await pressAdd();
    expect(add).not.toHaveBeenCalled();expect(screen.getByLabelText('Assignment 2: needs review')).toBeTruthy();
  });
  it('requires a single choice for conflicting server matches in one Moodle group', async () => {
    await open({ ...result, proposals: result.proposals.slice(0,2).map((p,i) => ({ ...p, courseId: i ? 'c2':'c1' })) });
    await pressAdd();expect(add).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Put CS336-A FA26 in MATH 251' }));await pressAdd();
    expect(add.mock.calls[0][0].map(t => t.courseId)).toEqual(['c2','c2']);
  });
  it('rechecks duplicates when changing the course for a group', async () => {
    await open({ ...result, proposals: [{ ...result.proposals[0], title:'Midterm',dueWeek:6 }] });
    fireEvent.press(screen.getByRole('button', { name: 'Put CS336-A FA26 in MATH 251' }));
    expect(screen.getByTestId('draft-duplicate-hint-0')).toHaveTextContent('Already in your semester for MATH 251, week 6. Remove it unless it is a different assignment.');
  });
});
