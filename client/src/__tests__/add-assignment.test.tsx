import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';
import AddAssignmentScreen from '../app/add-assignment';
import CoursesScreen from '../app/(tabs)/courses';
import WeekScreen from '../app/(tabs)/week';
import { addTasks, NewTask } from '../lib/api';
import { Semester } from '../lib/types';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * Usability test 2: adding one assignment by hand meant typing a "Week N:"
 * line into the syllabus paste box. Testers called it "very janky" and
 * didn't expect to go through the syllabus screen. Add assignment is a plain
 * form: course, title, due week and hours.
 */

const mockPush = jest.fn();
let mockParams: { courseId?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

// No server in these tests: addTasks is replaced with a fake.
jest.mock('../lib/api', () => ({
  fetchSemester: jest.fn(),
  fetchCheckinQuestion: jest.fn(async () => null),
  addTasks: jest.fn(),
}));
const addTasksMock = addTasks as jest.MockedFunction<typeof addTasks>;

beforeEach(() => {
  mockPush.mockReset();
  mockParams = {};
  addTasksMock.mockReset();
  addTasksMock.mockImplementation(async (tasks: NewTask[]) =>
    tasks.map((t, i) => ({ ...t, id: `new-${i + 1}`, done: false }))
  );
});

jest.setTimeout(30000);

/** The newest task's title and week, so a test can see it join the semester. */
function Probe() {
  const { semester } = useSemester();
  const last = semester.tasks[semester.tasks.length - 1];
  return <Text testID="last-task">{`${semester.tasks.length} ${last.title} ${last.courseId} ${last.dueWeek} ${last.estimatedHours}`}</Text>;
}

function renderForm(semester: Semester = wallSemester) {
  render(
    <SemesterProvider initial={semester}>
      <AddAssignmentScreen />
      {semester.tasks.length > 0 && <Probe />}
    </SemesterProvider>
  );
}

const type = (box: 'title' | 'week' | 'hours', text: string) =>
  fireEvent.changeText(screen.getByTestId(`add-assignment-${box}`), text);
const pressAdd = async () => {
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Add assignment' }));
  });
};

describe('Add assignment', () => {
  it('lists the courses and starts on the first, at this week', () => {
    renderForm();
    expect(screen.getByRole('button', { name: 'CS 262' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'MATH 251' })).not.toBeSelected();
    expect(screen.getByTestId('add-assignment-week').props.value).toBe('3');
    expect(screen.getByTestId('add-assignment-title').props.value).toBe('');
  });

  it('starts on the course it was opened from', () => {
    mockParams = { courseId: 'c2' };
    renderForm();
    expect(screen.getByRole('button', { name: 'MATH 251' })).toBeSelected();
  });

  it('saves on the server, adds it to the semester, and clears the boxes for the next one', async () => {
    renderForm();
    fireEvent.press(screen.getByRole('button', { name: 'MATH 251' }));
    type('title', '  Homework 3 ');
    type('week', '6');
    type('hours', '2.5');
    await pressAdd();

    expect(addTasksMock).toHaveBeenCalledWith([
      { courseId: 'c2', title: 'Homework 3', dueWeek: 6, estimatedHours: 2.5 },
    ]);
    expect(screen.getByTestId('last-task')).toHaveTextContent(`${wallSemester.tasks.length + 1} Homework 3 c2 6 2.5`);
    expect(screen.getByTestId('add-assignment-status')).toHaveTextContent('Added Homework 3 to MATH 251, due week 6.');
    expect(screen.getByTestId('add-assignment-title').props.value).toBe('');
    expect(screen.getByTestId('add-assignment-hours').props.value).toBe('');
    expect(screen.getByTestId('add-assignment-week').props.value).toBe('6');
  });

  it('allows leaving the hours blank', async () => {
    renderForm();
    type('title', 'Reading 2');
    await pressAdd();
    expect(addTasksMock).toHaveBeenCalledWith([
      { courseId: 'c1', title: 'Reading 2', dueWeek: 3, estimatedHours: null },
    ]);
  });

  it.each([
    ['no title', '', '4', '', 'Give the assignment a title.'],
    ['week 0', 'Quiz', '0', '', 'The week must be a whole number from 1 to 15.'],
    ['week 16', 'Quiz', '16', '', 'The week must be a whole number from 1 to 15.'],
    ['101 hours', 'Quiz', '4', '101', 'Hours must be more than 0 and up to 100, or left blank.'],
  ])('refuses %s without calling the server', async (_case, title, week, hours, problem) => {
    renderForm();
    type('title', title);
    type('week', week);
    type('hours', hours);
    await pressAdd();
    expect(screen.getByTestId('add-assignment-problem')).toHaveTextContent(problem);
    expect(addTasksMock).not.toHaveBeenCalled();
  });

  it('keeps what was typed and says why when saving fails', async () => {
    addTasksMock.mockRejectedValue(new Error('Could not reach the server at http://x'));
    renderForm();
    type('title', 'Homework 3');
    await pressAdd();
    expect(screen.getByTestId('add-assignment-problem')).toHaveTextContent(
      'Could not save, so nothing was added. Could not reach the server at http://x'
    );
    expect(screen.getByTestId('add-assignment-title').props.value).toBe('Homework 3');
    expect(screen.getByTestId('last-task')).toHaveTextContent(new RegExp(`^${wallSemester.tasks.length} Old quiz`));
  });

  it('uses the semester length for the week limit', async () => {
    renderForm({ ...wallSemester, semesterWeeks: 16 });
    type('title', 'Final');
    type('week', '16');
    await pressAdd();
    expect(addTasksMock).toHaveBeenCalledWith([{ courseId: 'c1', title: 'Final', dueWeek: 16, estimatedHours: null }]);
  });

  it('asks for a course first when there are none', () => {
    renderForm({ ...wallSemester, courses: [], tasks: [] });
    expect(screen.getByText('Add a course first')).toBeTruthy();
    expect(screen.queryByTestId('add-assignment-title')).toBeNull();
  });
});

describe('where Add assignment is', () => {
  it('is on Courses, next to Syllabus', () => {
    render(<SemesterProvider initial={wallSemester}><CoursesScreen /></SemesterProvider>);
    fireEvent.press(screen.getByRole('button', { name: 'Add an assignment' }));
    expect(mockPush).toHaveBeenCalledWith('/add-assignment');
  });

  it('is on This week', () => {
    render(<SemesterProvider initial={wallSemester}><WeekScreen /></SemesterProvider>);
    fireEvent.press(screen.getByRole('button', { name: /^Add an assignment/ }));
    expect(mockPush).toHaveBeenCalledWith('/add-assignment');
  });
});
