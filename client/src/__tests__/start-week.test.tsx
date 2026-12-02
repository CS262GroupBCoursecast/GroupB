import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Font from 'expo-font';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Forecast from '../app/(tabs)/index';
import TaskDetail from '../app/task/[id]';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';
import { Semester, Task } from '../lib/types';

const mockPush = jest.fn();
let mockId = 'proj';
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useLocalSearchParams: () => ({ id: mockId }) }));
beforeAll(async () => { await Font.loadAsync(Ionicons.font); });
beforeEach(() => { mockPush.mockClear(); mockId = 'proj'; });
function details(change: Partial<Task> = {}, currentWeek = 3, weekHours: Semester['weekHours'] = []) {
  const task = { ...wallSemester.tasks[0], ...change };
  render(<SemesterProvider initial={{ ...wallSemester, currentWeek, weekHours, tasks: [task] }}><TaskDetail /></SemesterProvider>);
}
function forecast(semester = wallSemester) {
  render(<SemesterProvider initial={semester}><Forecast /></SemesterProvider>);
}

describe('#245 start guidance', () => {
  it('shows the earlier start directly after Due and explains the hours', () => {
    details();
    expect(screen.getByTestId('task-start').props.accessibilityLabel).toBe('Start: Week 5');
    expect(screen.getByText('Starting in week 5 spreads its 20 hours so week 6 fits.')).toBeTruthy();
  });
  it.each([5, 6])('says Now when start has arrived (current week %s)', (week) => {
    details({}, week);
    expect(screen.getByTestId('task-start').props.accessibilityLabel).toBe('Start: Now');
    expect(screen.getByText('Starting now spreads its 20 hours so week 6 fits.')).toBeTruthy();
  });
  it.each([
    ['equal', { spreadWeeks: 1, estimatedHours: 8 }],
    ['unknown estimate', { estimatedHours: null }],
    ['done', { done: true }],
  ] as [string, Partial<Task>][])('hides details guidance for %s', (_label, change) => {
    details(change);
    expect(screen.queryByTestId('task-start')).toBeNull();
    expect(screen.queryByTestId('task-start-explanation')).toBeNull();
  });
  it('uses the due week own capacity and wholeHours rounding', () => {
    details({ estimatedHours: 20.2, spreadWeeks: 1 }, 1, [{ week: 6, hours: 5 }]);
    expect(screen.getByTestId('task-start').props.accessibilityLabel).toBe('Start: Week 2');
    expect(screen.getByText('Starting in week 2 spreads its 21 hours so week 6 fits.')).toBeTruthy();
  });
  it('shows the earlier start in the week list and opens that assignment', () => {
    forecast(); fireEvent.press(screen.getByTestId('week-bar-6'));
    expect(screen.getByText('Start in week 5')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Big project, CS 262' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: 'proj' } });
  });
  it('shows Start now based on current week, not the selected week', () => {
    forecast({ ...wallSemester, currentWeek: 5 }); fireEvent.press(screen.getByTestId('week-bar-6'));
    expect(screen.getByText('Start now')).toBeTruthy();
  });
  it('omits week-list guidance for equal, unknown and done tasks', () => {
    forecast({ ...wallSemester, tasks: [
      { ...wallSemester.tasks[0], spreadWeeks: 1, estimatedHours: 8 },
      { ...wallSemester.tasks[1], estimatedHours: null },
      { ...wallSemester.tasks[2], dueWeek: 6, done: true },
    ] });
    fireEvent.press(screen.getByTestId('week-bar-6'));
    expect(screen.queryByText(/^Start (in week|now)/)).toBeNull();
  });
  it('uses the same own-week capacity in the week list', () => {
    forecast({ ...wallSemester, currentWeek: 1, weekHours: [{ week: 6, hours: 5 }] });
    fireEvent.press(screen.getByTestId('week-bar-6'));
    expect(screen.getByText('Start in week 3')).toBeTruthy();
  });
  it('opens the recommendation from its headline while Plan this week keeps its route', () => {
    forecast();
    fireEvent.press(screen.getByRole('link', { name: 'Start working on Big project in week 5.' }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/task/[id]', params: { id: 'proj' } });
    fireEvent.press(screen.getByRole('link', { name: 'Plan this week' }));
    expect(mockPush).toHaveBeenLastCalledWith('/week');
  });
});

