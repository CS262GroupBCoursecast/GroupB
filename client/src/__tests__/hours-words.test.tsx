import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import SemesterScreen from '../app/(tabs)/index';
import { saveWeekHours } from '../lib/api';
import { HOURS_WORDS } from '../lib/hours-words';
import { Semester } from '../lib/types';
import { weekBarHintStorage } from '../lib/week-bar-hint';
import { SAVED_MS } from '../components/Busy';
import { WeekHoursEditor } from '../components/WeekHoursEditor';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * #354, from usability test 2: asked to change week 5 only, the participant
 * changed an assignment's hours instead, and never tapped the week's small
 * "Change" link. So the bars say they can be tapped, a week's detail has a
 * real "Change hours for week 5" button right under its header, and the two
 * numbers have different names everywhere: "hours a week" for the dashed
 * line, "hours for week N" for one week.
 *
 * wallSemester: 10 hours a week, week 3 now; week 5 has 10 hours of work.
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

jest.mock('../lib/week-bar-hint', () => ({
  weekBarHintStorage: { opened: jest.fn(() => false), markOpened: jest.fn() },
}));
const mockHint = jest.mocked(weekBarHintStorage);

jest.setTimeout(30000);

beforeEach(() => {
  mockHint.opened.mockReset().mockReturnValue(false);
  mockHint.markOpened.mockReset();
  jest.mocked(saveWeekHours).mockReset();
});

function renderForecast(semester: Semester = wallSemester) {
  return render(
    <SemesterProvider initial={semester}>
      <SemesterScreen />
    </SemesterProvider>
  );
}

const openWeek = (week: number) => fireEvent.press(screen.getByTestId(`week-bar-${week}`));
const withOwnHours = (week: number, hours: number): Semester => ({ ...wallSemester, weekHours: [{ week, hours }] });

describe('the hint that the bars can be tapped', () => {
  it('shows under the chart until the student opens a week', () => {
    renderForecast();
    expect(screen.getByTestId('week-bar-hint')).toHaveTextContent('Tap a bar to see a week or change just its hours');
    openWeek(5);
    expect(screen.queryByTestId('week-bar-hint')).toBeNull();
    expect(mockHint.markOpened).toHaveBeenCalledTimes(1);
  });

  it('stays gone after the week is closed again, and is only remembered once', () => {
    renderForecast();
    openWeek(5);
    openWeek(5);
    openWeek(6);
    expect(screen.queryByTestId('week-bar-hint')).toBeNull();
    expect(mockHint.markOpened).toHaveBeenCalledTimes(1);
  });

  it('does not show for a student who has opened a week before', () => {
    mockHint.opened.mockReturnValue(true);
    renderForecast();
    expect(screen.queryByTestId('week-bar-hint')).toBeNull();
  });
});

describe("a week's detail", () => {
  it('puts the work against the hours set aside in the header', () => {
    renderForecast(withOwnHours(5, 25));
    openWeek(5);
    expect(screen.getByTestId('week-detail-header')).toHaveTextContent('Week 5 · 10 of 25 hours');
  });

  it("shows the week's number beside the hours a week, then a button to change the week", () => {
    renderForecast();
    openWeek(5);
    expect(screen.getByTestId('own-week-hours-chip')).toHaveTextContent('Week 5: 10 h');
    expect(screen.getByTestId('weekly-hours-chip')).toHaveTextContent('Every week: 10 h');
    const button = screen.getByTestId('own-week-hours-change');
    expect(button).toHaveTextContent(/Change hours for week 5$/);
    expect(button.props.accessibilityRole).toBe('button');
  });

  it('has the button right under the header, above the assignments', () => {
    renderForecast();
    openWeek(6);
    expect(screen.getByTestId('week-detail')).toHaveTextContent(/^Week 6 · 18 of 10 hours.*Change hours for week 6.*Big project/);
  });

  it('says when the hours are for that week only, with a way back to the hours a week', () => {
    renderForecast(withOwnHours(5, 25));
    openWeek(5);
    expect(screen.getByTestId('own-week-hours-chip')).toHaveTextContent('Week 5 only: 25 h');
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
    expect(screen.getByTestId('own-week-hours-change')).toHaveTextContent(/Change hours for week 7$/);
  });
});

describe('the chart', () => {
  it("draws a week's own hours with their number, and no number on the other weeks", () => {
    renderForecast(withOwnHours(5, 25));
    expect(screen.getByTestId('own-week-line-label-5', { includeHiddenElements: true })).toHaveTextContent('25 h');
    expect(screen.queryByTestId('own-week-line-label-6', { includeHiddenElements: true })).toBeNull();
  });

  it('says the dashed line is the hours a week, for every week, with its own button', () => {
    renderForecast();
    expect(screen.getByText('Dashed line: 10 hours a week, for every week')).toBeTruthy();
    const button = screen.getByTestId('capacity-change');
    expect(button).toHaveTextContent(/Change hours a week$/);
    expect(button.props.accessibilityRole).toBe('button');
  });

  it('opens an editor named for every week', () => {
    renderForecast();
    fireEvent.press(screen.getByTestId('capacity-change'));
    expect(within(screen.getByTestId('capacity-editor')).getByText('Hours a week, for every week')).toBeTruthy();
    expect(screen.getByTestId('capacity-input').props.accessibilityLabel).toBe('Hours a week, for every week');
  });
});

describe('after saving one week', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('flashes Saved, says the whole message to a screen reader, then goes away', async () => {
    render(<WeekHoursEditor week={5} weeklyCapacity={15} ownHours={null} onSave={async () => {}} />);
    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    fireEvent.changeText(screen.getByTestId('own-week-hours-input'), '20');
    fireEvent.press(screen.getByTestId('own-week-hours-save'));
    await act(async () => {});

    const saved = screen.getByTestId('own-week-hours-saved');
    expect(saved).toHaveTextContent(/Saved$/);
    expect(saved).not.toHaveTextContent(/your other weeks/);
    expect(saved.props.accessibilityLabel).toBe('Saved. Week 5 now has 20 hours; your other weeks stay at 15 hours a week.');

    act(() => { jest.advanceTimersByTime(SAVED_MS); });
    expect(screen.queryByTestId('own-week-hours-saved')).toBeNull();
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
