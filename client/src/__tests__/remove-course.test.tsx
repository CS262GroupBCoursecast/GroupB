import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';
import CoursesScreen from '../app/(tabs)/courses';
import WeekScreen from '../app/(tabs)/week';
import { fetchSemester, leaveCourse } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * Removing a course (TJ's bug list; usability test, 30 Nov 2026: "allow
 * people to delete a course"). wallSemester has CS 262 (c1: Big project,
 * Paper, Discussion post) and MATH 251 (c2: Midterm, Old quiz).
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  leaveCourse: jest.fn(),
  fetchSemester: jest.fn(),
}));
const mockLeave = jest.mocked(leaveCourse);
const mockFetchSemester = jest.mocked(fetchSemester);

jest.setTimeout(30000);

/** Answers the confirmation the way the student would. */
function answer(choice: 'Remove' | 'Cancel') {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((b) => b.text === choice)?.onPress?.();
  });
}

function renderApp() {
  render(
    <SemesterProvider initial={wallSemester}>
      <CoursesScreen />
      <WeekScreen />
    </SemesterProvider>
  );
}

beforeEach(() => {
  mockLeave.mockReset();
  jest.restoreAllMocks();
});

describe('Removing a course', () => {
  it('offers Remove on every course card', () => {
    renderApp();
    expect(screen.getByRole('button', { name: 'Remove CS 262 from your semester' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove MATH 251 from your semester' })).toBeTruthy();
  });

  it('asks first, saying the work for it goes too', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    renderApp();
    fireEvent.press(screen.getByRole('button', { name: 'Remove CS 262 from your semester' }));
    expect(alert).toHaveBeenCalledWith(
      'Remove CS 262?',
      expect.stringMatching(/its 3 assignments/),
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
        expect.objectContaining({ text: 'Remove', style: 'destructive' }),
      ])
    );
    expect(screen.getByTestId('course-c1')).toBeTruthy();
  });

  it('takes the course and its assignments off every screen once confirmed', async () => {
    answer('Remove');
    renderApp();
    expect(screen.getByText('Discussion post')).toBeTruthy(); // CS 262 work on This week
    fireEvent.press(screen.getByRole('button', { name: 'Remove CS 262 from your semester' }));
    await act(async () => {});
    expect(screen.queryByTestId('course-c1')).toBeNull();
    expect(screen.queryByText('Discussion post')).toBeNull();
    expect(screen.getByTestId('course-c2')).toBeTruthy(); // the other course stays
  });

  it('keeps everything when the student cancels', async () => {
    answer('Cancel');
    renderApp();
    fireEvent.press(screen.getByRole('button', { name: 'Remove CS 262 from your semester' }));
    await act(async () => {});
    expect(screen.getByTestId('course-c1')).toBeTruthy();
  });

  describe('with the server', () => {
    async function renderFromServer() {
      mockFetchSemester.mockResolvedValue(wallSemester);
      render(
        <SemesterProvider>
          <CoursesScreen />
          <WeekScreen />
        </SemesterProvider>
      );
      await act(async () => {});
    }

    it('asks the server first, then removes what it removed', async () => {
      mockLeave.mockResolvedValue(['proj', 'paper', 'post']);
      answer('Remove');
      await renderFromServer();
      fireEvent.press(screen.getByRole('button', { name: 'Remove CS 262 from your semester' }));
      await act(async () => {});
      expect(mockLeave).toHaveBeenCalledWith('c1');
      expect(screen.queryByTestId('course-c1')).toBeNull();
      expect(screen.queryByText('Discussion post')).toBeNull();
    });

    it("keeps the course, and says so, when the server could not remove it", async () => {
      mockLeave.mockRejectedValue(new Error('Could not reach the server.'));
      answer('Remove');
      await renderFromServer();
      fireEvent.press(screen.getByRole('button', { name: 'Remove CS 262 from your semester' }));
      await act(async () => {});
      expect(screen.getByTestId('course-c1')).toBeTruthy();
      expect(screen.getByRole('alert')).toHaveTextContent('Could not remove CS 262. Could not reach the server.');
    });
  });
});
