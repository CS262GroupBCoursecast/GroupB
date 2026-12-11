import { fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import SemesterScreen from '../app/(tabs)/index';
import { HOURS_WORDS } from '../lib/hours-words';
import { Semester } from '../lib/types';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * #354, from usability test 2: asked to change week 5 only, the participant
 * changed an assignment's hours instead, and never tapped the week's small
 * "Change" link. So a week's detail has a real button, "Change hours for
 * week 5", and the two numbers have different names everywhere: "hours a
 * week" for the dashed line, "hours for week N" for one week.
 *
 * wallSemester: 10 hours a week, week 3 now.
 */

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('../lib/api', () => ({
  fetchCalendarChanges: jest.fn(async () => null),
  fetchReminder: jest.fn(async () => null),
  fetchSemester: jest.fn(),
  fetchCheckinQuestion: jest.fn(async () => null),
  saveWeekHours: jest.fn(),
}));

jest.setTimeout(30000);

function renderForecast(semester: Semester = wallSemester) {
  return render(
    <SemesterProvider initial={semester}>
      <SemesterScreen />
    </SemesterProvider>
  );
}

const openWeek = (week: number) => fireEvent.press(screen.getByTestId(`week-bar-${week}`));
const withOwnHours = (week: number, hours: number): Semester => ({ ...wallSemester, weekHours: [{ week, hours }] });

describe("a week's detail", () => {
  it('says how many hours the week has, then a button to change them', () => {
    renderForecast();
    openWeek(5);
    expect(screen.getByTestId('own-week-hours-line')).toHaveTextContent('Week 5: 10 hours set aside');
    const button = screen.getByTestId('own-week-hours-change');
    expect(button).toHaveTextContent('Change hours for week 5');
    expect(button.props.accessibilityRole).toBe('button');
  });

  it('says when the hours are for that week only, with a way back to the hours a week', () => {
    renderForecast(withOwnHours(5, 25));
    openWeek(5);
    expect(screen.getByTestId('own-week-hours-line')).toHaveTextContent('Week 5: 25 hours set aside, for this week only');
    expect(screen.getByTestId('own-week-hours-clear')).toHaveTextContent('Go back to 10 hours a week');
  });

  it('opens an editor for that week only, which says the other weeks stay', () => {
    renderForecast();
    openWeek(5);
    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    const editor = screen.getByTestId('own-week-hours-editor');
    expect(editor).toHaveTextContent(/Hours for week 5 only/);
    expect(editor).toHaveTextContent(/Your other weeks stay at 10 hours a week\./);
    expect(screen.getByTestId('own-week-hours-input').props.accessibilityLabel).toBe('Hours for week 5 only');
  });

  it('follows the week that is open', () => {
    renderForecast();
    openWeek(7);
    expect(screen.getByTestId('own-week-hours-change')).toHaveTextContent('Change hours for week 7');
  });
});

describe('the line under the chart', () => {
  it('says the dashed line is the hours a week, for every week, with its own button', () => {
    renderForecast();
    expect(screen.getByText('Dashed line: 10 hours a week, for every week')).toBeTruthy();
    const button = screen.getByTestId('capacity-change');
    expect(button).toHaveTextContent('Change hours a week');
    expect(button.props.accessibilityRole).toBe('button');
  });

  it('opens an editor named for every week', () => {
    renderForecast();
    fireEvent.press(screen.getByTestId('capacity-change'));
    expect(within(screen.getByTestId('capacity-editor')).getByText('Hours a week, for every week')).toBeTruthy();
    expect(screen.getByTestId('capacity-input').props.accessibilityLabel).toBe('Hours a week, for every week');
  });
});

describe('the two numbers never share a name', () => {
  it('the two buttons are worded differently, on screen and to a screen reader', () => {
    renderForecast();
    openWeek(3);
    const week = screen.getByTestId('own-week-hours-change');
    const weekly = screen.getByTestId('capacity-change');
    expect(week).not.toHaveTextContent(HOURS_WORDS.weekly.change);
    expect(week.props.accessibilityLabel).not.toBe(weekly.props.accessibilityLabel);
  });

  it('every week’s button names its week, never just "Change"', () => {
    for (let week = 1; week <= 15; week += 1) {
      expect(HOURS_WORDS.week.change(week)).toBe(`Change hours for week ${week}`);
      expect(HOURS_WORDS.week.change(week)).not.toBe(HOURS_WORDS.weekly.change);
    }
  });

  it('Forecast no longer says "weekly number"', () => {
    renderForecast(withOwnHours(5, 25));
    openWeek(5);
    expect(screen.queryByText(/weekly number/)).toBeNull();
    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    expect(screen.queryByText(/weekly number/)).toBeNull();
  });
});
