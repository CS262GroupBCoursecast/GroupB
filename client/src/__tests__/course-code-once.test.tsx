import { render, screen, within } from '@testing-library/react-native';
import React from 'react';
import TaskDetailScreen from '../app/task/[id]';
import { CourseCards } from '../components/CourseCards';
import { courseSpikes } from '../lib/difficulty';
import { Semester } from '../lib/types';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * Usability test 2: courses made without a name (#319) are saved with their
 * code as the name, and screens read "CS 112 · CS 112". The code shows once.
 */
let mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));

/** The sample, with MATH 251 saved the way a course with no name is: its code as its name. */
const unnamed: Semester = {
  ...wallSemester,
  courses: wallSemester.courses.map((c) => (c.code === 'MATH 251' ? { ...c, name: c.code } : c)),
};
const math = unnamed.courses.find((c) => c.code === 'MATH 251')!;

describe('a course with no name of its own', () => {
  it('shows its code once on an assignment', () => {
    mockParams = { id: 'exam' };
    render(<SemesterProvider initial={unnamed}><TaskDetailScreen /></SemesterProvider>);
    expect(screen.getByText('MATH 251')).toBeTruthy();
    expect(screen.queryByText('MATH 251 · MATH 251')).toBeNull();
  });

  it('shows its code once on its course card', () => {
    render(<CourseCards semester={unnamed} summaries={courseSpikes(unnamed)} />);
    const card = within(screen.getByTestId(`course-${math.id}`));
    expect(card.getAllByText('MATH 251')).toHaveLength(1);
  });

  it('still shows a real name next to the code', () => {
    mockParams = { id: 'exam' };
    render(<SemesterProvider initial={wallSemester}><TaskDetailScreen /></SemesterProvider>);
    expect(screen.getByText('MATH 251 · Linear Algebra')).toBeTruthy();
  });
});
