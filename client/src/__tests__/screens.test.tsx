import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import { Semester } from '../lib/types';
import { SemesterProvider } from '../state/semester-store';
import CoursesScreen from '../app/(tabs)/courses';
import SemesterScreen from '../app/(tabs)/index';
import WeekScreen from '../app/(tabs)/week';

// The screens only use the router to navigate, which is not what we are
// testing here.
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

/** A small semester we can reason about exactly. */
const fixture: Semester = {
  label: 'Fall 2026',
  currentWeek: 3,
  weeklyCapacity: 10,
  courses: [
    { id: 'c1', code: 'CS 262', name: 'Software Engineering', attendance: { allowed: 4, used: 1 } },
    { id: 'c2', code: 'MATH 251', name: 'Linear Algebra', attendance: null },
  ],
  tasks: [
    { id: 'late', courseId: 'c2', title: 'Syllabus quiz', dueWeek: 2, estimatedHours: 1, done: false },
    { id: 'now', courseId: 'c1', title: 'Vision statement', dueWeek: 3, estimatedHours: 4, done: false },
    { id: 'soon', courseId: 'c1', title: 'Prototype demo', dueWeek: 5, estimatedHours: 2, done: false },
    { id: 'wall', courseId: 'c2', title: 'Midterm 1', dueWeek: 4, estimatedHours: 30, done: false },
    { id: 'gone', courseId: 'c1', title: 'Team contract', dueWeek: 1, estimatedHours: 1, done: true },
  ],
};

function renderWith(ui: React.ReactElement) {
  return render(<SemesterProvider initial={fixture}>{ui}</SemesterProvider>);
}

describe('Semester screen', () => {
  it('names the semester and the week we are in', () => {
    renderWith(<SemesterScreen />);
    expect(screen.getByText('Fall 2026')).toBeTruthy();
    expect(screen.getByText(/Week 3 of 15/)).toBeTruthy();
  });

  it('draws a bar for the first and last week of the semester', () => {
    renderWith(<SemesterScreen />);
    expect(screen.getByTestId('week-bar-1')).toBeTruthy();
    expect(screen.getByTestId('week-bar-15')).toBeTruthy();
  });

  it('warns about the next week that does not fit', () => {
    renderWith(<SemesterScreen />);
    // 30 hours in week 4 against a capacity of 10.
    expect(screen.getByText(/Week 4 needs 30 hours/)).toBeTruthy();
  });
});

// Option A (#96): the course list moved from Forecast to the Courses tab.
describe('Courses screen', () => {
  it.each([[1, '1 course'], [2, '2 courses']])('labels the header when the course count is %i (#357)', (count, label) => {
    const courses = fixture.courses.slice(0, count);
    const tasks = fixture.tasks.filter((task) => courses.some((course) => course.id === task.courseId));
    render(<SemesterProvider initial={{ ...fixture, courses, tasks }}><CoursesScreen /></SemesterProvider>);
    expect(screen.getByText(`${label} · Fall 2026`)).toBeTruthy();
  });

  it('lists every course', () => {
    renderWith(<CoursesScreen />);
    // Course codes also appear on assignments, so look only in the course list.
    const courses = within(screen.getByTestId('courses'));
    expect(courses.getByText('CS 262')).toBeTruthy();
    expect(courses.getByText('MATH 251')).toBeTruthy();
  });

  it('does not display shared attendance on course cards', () => {
    renderWith(<CoursesScreen />);
    const courses = within(screen.getByTestId('courses'));
    expect(courses.queryByText('no policy')).toBeNull();
    expect(courses.queryByText('3 absences left')).toBeNull();
  });
});

describe('Week screen', () => {
  it('shows outstanding work with the overdue item first', () => {
    renderWith(<WeekScreen />);
    const titles = screen
      .getAllByText(/Syllabus quiz|Vision statement|Prototype demo|Midterm 1/)
      .map((node) => node.props.children);
    expect(titles[0]).toBe('Syllabus quiz');
  });

  it('leaves out work that is already done', () => {
    renderWith(<WeekScreen />);
    // Not in the work left to do; it is listed under Completed, open by default.
    expect(screen.queryByTestId('row-gone')).toBeNull();
    expect(screen.getByTestId('completed-gone')).toHaveTextContent(/Team contract/);
  });

  it('reports how many hours land this week', () => {
    renderWith(<WeekScreen />);
    expect(screen.getByText('Work this week')).toBeTruthy();
    expect(screen.getByLabelText('4 of your 10 hours set aside outside class for work this week')).toBeTruthy();
    // Only the 4-hour vision statement is due in week 3.
    expect(screen.getByTestId('week-hours')).toHaveTextContent(/4 \/ 10 hrs/);
  });

  it('removes a task from the list once it is marked done and the hours question is skipped', async () => {
    renderWith(<WeekScreen />);
    expect(screen.getByText('Vision statement')).toBeTruthy();

    await act(async () => { fireEvent.press(screen.getByTestId('done-now')); });
    fireEvent.press(screen.getByText('Skip')); // US-45: it moves after the question

    expect(screen.queryByTestId('row-now')).toBeNull();
    expect(screen.getByTestId('completed-now')).toHaveTextContent(/Vision statement/);
  });

  it('takes the finished work out of this week’s hours', async () => {
    renderWith(<WeekScreen />);
    expect(screen.getByTestId('week-hours')).toHaveTextContent(/4 \/ 10 hrs/);

    await act(async () => { fireEvent.press(screen.getByTestId('done-now')); });

    expect(screen.getByTestId('week-hours')).toHaveTextContent(/0 \/ 10 hrs/);
  });
});

describe('the two screens together', () => {
  it('lets finishing work on the week screen bring down the wall on the semester screen', async () => {
    // Both screens under one provider, which is how the app runs them.
    render(
      <SemesterProvider initial={fixture}>
        <SemesterScreen />
        <WeekScreen />
      </SemesterProvider>
    );

    // The 30-hour midterm in week 4 is the only thing over the 10-hour capacity.
    expect(screen.getByTestId('crunch-summary')).toHaveTextContent(
      /Week 4 needs 30 hours/
    );

    await act(async () => { fireEvent.press(screen.getByTestId('done-wall')); });

    expect(screen.getByTestId('crunch-summary')).toHaveTextContent(
      /No heavy weeks ahead/
    );
  });
});


it('explains what Forecast means', () => {
  renderWith(<SemesterScreen />);
  expect(screen.getByText('See how much schoolwork you have each week and plan ahead.')).toBeTruthy();
  expect(screen.queryAllByText(/allocated/i)).toHaveLength(0);
  expect(screen.queryAllByLabelText(/allocated/i)).toHaveLength(0);
});
