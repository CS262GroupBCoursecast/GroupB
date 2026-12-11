import { fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import UpcomingScreen from '../app/upcoming';
import WeekScreen from '../app/(tabs)/week';
import { Semester } from '../lib/types';
import { SemesterProvider } from '../state/semester-store';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const semester: Semester = {
  label: 'Fall 2026',
  currentWeek: 5,
  weeklyCapacity: 15,
  courses: [
    {
      id: 'c1',
      code: 'CS 262',
      name: 'Software Engineering',
      attendance: null,
    },
  ],
  tasks: [
    {
      id: 'current',
      courseId: 'c1',
      title: 'Current Homework',
      dueWeek: 5,
      estimatedHours: 2,
      done: false,
    },
    {
      id: 'next',
      courseId: 'c1',
      title: 'Next Week Homework',
      dueWeek: 6,
      estimatedHours: 3,
      done: false,
    },
    {
      id: 'project',
      courseId: 'c1',
      title: 'Final Project',
      dueWeek: 9,
      estimatedHours: 10,
      done: false,
    },
    {
      id: 'paper',
      courseId: 'c1',
      title: 'Research Paper',
      dueWeek: 7,
      estimatedHours: 5,
      done: false,
    },
    {
      id: 'reading',
      courseId: 'c1',
      title: 'Chapter Reading',
      dueWeek: 7,
      estimatedHours: null,
      done: false,
    },
    {
      id: 'completed',
      courseId: 'c1',
      title: 'Completed Assignment',
      dueWeek: 8,
      estimatedHours: 4,
      done: true,
    },
  ],
};

beforeEach(() => mockPush.mockReset());

function renderUpcoming(value: Semester = semester) {
  return render(
    <SemesterProvider initial={value}>
      <UpcomingScreen />
    </SemesterProvider>
  );
}

describe('upcoming assignments (#281)', () => {
  it('groups assignments by their due week', () => {
    renderUpcoming();

    const week7 = within(screen.getByTestId('upcoming-week-7'));

    expect(week7.getByText('Research Paper')).toBeTruthy();
    expect(week7.getByText('Chapter Reading')).toBeTruthy();

    const week9 = within(screen.getByTestId('upcoming-week-9'));

    expect(week9.getByText('Final Project')).toBeTruthy();
  });

  it('excludes current, next-week and completed assignments', () => {
    renderUpcoming();

    expect(screen.queryByText('Current Homework')).toBeNull();
    expect(screen.queryByText('Next Week Homework')).toBeNull();
    expect(screen.queryByText('Completed Assignment')).toBeNull();
  });

  it('shows assignments without an estimate', () => {
    renderUpcoming();

    expect(screen.getByText(/No estimate yet/)).toBeTruthy();
  });

  it('opens the selected assignment details', () => {
    renderUpcoming();

    fireEvent.press(screen.getByTestId('upcoming-task-paper'));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/task/[id]',
      params: { id: 'paper' },
    });
  });

  // Usability test 2: the list showed blank gray tiles while the details
  // showed "PJ" or "WR". The list now guesses the kind from the title too.
  it('shows the kind of work guessed from the title, like the details do', () => {
    renderUpcoming();

    const row = (id: string) => within(screen.getByTestId(`upcoming-task-${id}`));
    expect(row('project').getByLabelText('Project')).toBeTruthy();
    expect(row('paper').getByLabelText('Writing')).toBeTruthy();
    expect(row('reading').getByLabelText('Reading')).toBeTruthy();
    expect(screen.queryByLabelText('No category')).toBeNull();
  });

  it('keeps a kind the assignment already has over the guess', () => {
    renderUpcoming({
      ...semester,
      tasks: semester.tasks.map((t) => (t.id === 'paper' ? { ...t, category: 'exam' } : t)),
    });

    expect(within(screen.getByTestId('upcoming-task-paper')).getByLabelText('Exam')).toBeTruthy();
  });

  it('shows an empty message when nothing is upcoming', () => {
    renderUpcoming({ ...semester, tasks: [] });

    expect(
      screen.getByText('No upcoming assignments after next week.')
    ).toBeTruthy();
  });

  it('opens upcoming assignments from This week', () => {
    render(
      <SemesterProvider initial={semester}>
        <WeekScreen />
      </SemesterProvider>
    );

    fireEvent.press(screen.getByTestId('later-row'));

    expect(mockPush).toHaveBeenCalledWith('/upcoming');
  });
});
