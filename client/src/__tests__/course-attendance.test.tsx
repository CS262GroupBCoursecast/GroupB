import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import CoursesScreen from '../app/(tabs)/courses';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockSemester = {
  ...wallSemester,
  courses: [{ ...wallSemester.courses[0], attendance: { allowed: 4, used: 1 } }],
};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../components/CalendarLinkCard', () => ({ CalendarLinkCard: () => null }));
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  fetchSemester: jest.fn(async () => mockSemester),
}));

it('hides shared attendance for a real account, retaining the course and its workload', async () => {
  render(<SemesterProvider><CoursesScreen /></SemesterProvider>);
  const card = within(await screen.findByTestId('course-c1'));
  expect(card.queryByText('3 absences left')).toBeNull();
  expect(card.queryByLabelText(/absences/)).toBeNull();
  expect(card.getByText('CS 262')).toBeTruthy();
  expect(card.getByText('Software Engineering')).toBeTruthy();
  expect(card.getByText(/Busiest in weeks 5, 6 and 7/)).toBeTruthy();
  expect(card.getByRole('button', { name: 'Remove CS 262 from your semester' })).toBeTruthy();
});

it('also hides attendance in fixture mode, following the team decision', () => {
  const saved = process.env.EXPO_PUBLIC_USE_FIXTURE;
  process.env.EXPO_PUBLIC_USE_FIXTURE = '1';
  try {
    render(<SemesterProvider initial={mockSemester}><CoursesScreen /></SemesterProvider>);
    const card = within(screen.getByTestId('course-c1'));
    expect(card.queryByText('3 absences left')).toBeNull();
    expect(card.queryByLabelText(/absences/)).toBeNull();
    expect(card.getByText('CS 262')).toBeTruthy();
    expect(card.getByText(/Busiest in weeks 5, 6 and 7/)).toBeTruthy();
  } finally {
    if (saved === undefined) delete process.env.EXPO_PUBLIC_USE_FIXTURE;
    else process.env.EXPO_PUBLIC_USE_FIXTURE = saved;
  }
});
