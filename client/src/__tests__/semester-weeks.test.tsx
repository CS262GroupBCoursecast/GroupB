import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import Forecast from '../app/(tabs)/index';
import Week from '../app/(tabs)/week';
import SettingsScreen from '../app/settings';
import { WeekChip } from '../components/WeekChip';
import { startDateSummary, Welcome } from '../components/Welcome';
import { saveSemesterWeeks, setRequestAuth } from '../lib/api';
import { scanSyllabus } from '../lib/inputs';
import { checkDraft } from '../lib/review';
import { checkTaskEdit, editTextFor } from '../lib/task-edit';
import { afterSemester, Semester, weeksIn } from '../lib/types';
import { currentWeekFrom } from '../lib/week';
import { assignmentsInWeek, weeklyLoad } from '../lib/workload';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../state/session', () => ({ useOptionalSession: () => null }));

/**
 * #320: a semester can be 1 to 30 weeks long, 15 until the student says
 * otherwise. Every screen counts the weeks it has, and work due after a
 * shortened end stays, marked as after the semester.
 */

const withWeeks = (semesterWeeks: number, extra: Partial<Semester> = {}): Semester => ({
  ...wallSemester,
  semesterWeeks,
  ...extra,
});

describe('the length (#320)', () => {
  it('is 15 weeks when the student has not said, and anything from 1 to 30 when they have', () => {
    expect(weeksIn(wallSemester)).toBe(15);
    expect(weeksIn(withWeeks(1))).toBe(1);
    expect(weeksIn(withWeeks(30))).toBe(30);
    expect(weeksIn(withWeeks(31))).toBe(15);
    expect(weeksIn(withWeeks(2.5))).toBe(15);
  });

  it('marks work due after the last week as after the semester', () => {
    expect(afterSemester({ dueWeek: 11 }, { semesterWeeks: 10 })).toBe(true);
    expect(afterSemester({ dueWeek: 10 }, { semesterWeeks: 10 })).toBe(false);
    expect(afterSemester({ dueWeek: 15 }, {})).toBe(false);
  });

  it('keeps the current week inside the semester', () => {
    const today = new Date(2026, 11, 8, 12);
    expect(currentWeekFrom('2026-09-01', today)).toBe(15);
    expect(currentWeekFrom('2026-09-01', today, 12)).toBe(12);
    expect(currentWeekFrom('2026-09-01', new Date(2026, 11, 30, 12), 20)).toBe(18);
  });

  it('says how far into a longer semester a start date is', () => {
    const today = new Date(2026, 11, 30, 12);
    expect(startDateSummary('2026-09-01', today)).toMatch(/That is more than 15 weeks ago\.$/);
    expect(startDateSummary('2026-09-01', today, 20)).toMatch(/That makes this week 18\.$/);
  });
});

describe('the checks use the length', () => {
  const draft = { title: 'Final paper', week: '18', hours: '' };

  it('accepts week 18 in a 20-week semester and refuses it in a 15-week one', () => {
    expect(checkDraft(draft).ok).toBe(false);
    expect(checkDraft(draft, 20).ok).toBe(true);
    expect(checkDraft({ ...draft, week: '21' }, 20)).toEqual({ ok: false, error: 'The week must be a whole number from 1 to 20.' });
  });

  it('moves a task only inside the semester', () => {
    const task = wallSemester.tasks[0];
    const text = { ...editTextFor(task), dueWeek: '12' };
    expect(checkTaskEdit(task, text, 10)).toEqual({ ok: false, problem: 'The due week must be a whole number from 1 to 10.' });
    expect(checkTaskEdit(task, text, 12).ok).toBe(true);
  });

  it('reads syllabus lines up to the last week', () => {
    const text = 'Week 16: Final project (10 hours)\nWeek 4: Lab (2 hours)';
    expect(scanSyllabus(text, 'c1').tasks.map((t) => t.dueWeek)).toEqual([4]);
    expect(scanSyllabus(text, 'c1', 16).tasks.map((t) => t.dueWeek)).toEqual([16, 4]);
  });

  it('keeps work after a shortened end off the forecast, and off the week lists too', () => {
    const tasks = [{ id: 'late', courseId: 'c1', title: 'Late paper', dueWeek: 12, estimatedHours: 6, done: false }];
    expect(weeklyLoad(tasks, 10)).toHaveLength(10);
    expect(weeklyLoad(tasks, 10).reduce((sum, load) => sum + load.hours, 0)).toBe(0);
    expect(assignmentsInWeek(tasks, 12, 10)).toEqual([]);
    expect(assignmentsInWeek(tasks, 12, 20)).toHaveLength(1);
  });
});

describe('the screens count the semester\'s weeks', () => {
  it('says "Week 3 of 12"', () => {
    render(<WeekChip week={3} of={12} />);
    expect(screen.getByText('Week 3 of 12')).toBeTruthy();
  });

  it.each([10, 20])('draws %i bars on Forecast for a %i-week semester', (weeks) => {
    render(<SemesterProvider initial={withWeeks(weeks)}><Forecast /></SemesterProvider>);
    expect(screen.getByTestId(`week-bar-${weeks}`)).toBeTruthy();
    expect(screen.queryByTestId(`week-bar-${weeks + 1}`)).toBeNull();
    expect(screen.getByText(`Week 3 of ${weeks}`)).toBeTruthy();
  });

  it('marks work due after the semester on This week', () => {
    const semester = withWeeks(6, {
      currentWeek: 6,
      tasks: [{ id: 'late', courseId: 'c1', title: 'Paper', dueWeek: 7, estimatedHours: 14, done: false }],
    });
    render(<SemesterProvider initial={semester}><Week /></SemesterProvider>);
    expect(screen.getByTestId('after-semester-late')).toHaveTextContent('After the semester · week 7');
    // No "Start this week" for work after the semester.
    expect(screen.queryByText('Start this week')).toBeNull();
  });
});

describe('Settings sets the length (#320)', () => {
  let store = '';
  function Probe() {
    const { semester } = useSemester();
    store = `${weeksIn(semester)}|${semester.tasks.length}`;
    return null;
  }

  it('shows the length under the start date and saves a new one', async () => {
    render(<SemesterProvider initial={wallSemester}><SettingsScreen /><Probe /></SemesterProvider>);
    expect(screen.getByLabelText('Weeks in the semester, 15')).toBeTruthy();

    fireEvent.press(screen.getByTestId('settings-weeks'));
    fireEvent.press(screen.getByTestId('settings-weeks-input-pick-16'));
    fireEvent.press(screen.getByTestId('settings-weeks-save'));

    await waitFor(() => expect(store).toBe('16|5'));
    expect(screen.getByTestId('settings-weeks-saved')).toBeTruthy();
  });

  it('says how many assignments a shorter semester leaves after its end, and keeps them', async () => {
    render(<SemesterProvider initial={wallSemester}><SettingsScreen /><Probe /></SemesterProvider>);
    fireEvent.press(screen.getByTestId('settings-weeks'));
    fireEvent.changeText(screen.getByTestId('settings-weeks-input'), '5');
    expect(screen.getByTestId('settings-weeks-past-end')).toHaveTextContent(
      '3 assignments are due after week 5. They stay, marked as after the semester.'
    );
    fireEvent.press(screen.getByTestId('settings-weeks-save'));
    await waitFor(() => expect(store).toBe('5|5'));
  });

  it('refuses a length outside 1 to 30 and keeps the old one', () => {
    render(<SemesterProvider initial={wallSemester}><SettingsScreen /><Probe /></SemesterProvider>);
    fireEvent.press(screen.getByTestId('settings-weeks'));
    fireEvent.changeText(screen.getByTestId('settings-weeks-input'), '31');
    fireEvent.press(screen.getByTestId('settings-weeks-save'));
    expect(screen.getByTestId('settings-problem')).toHaveTextContent('Enter whole weeks from 1 to 30.');
    expect(store).toBe('15|5');
  });
});

describe('welcome step 2 asks for the length (#320)', () => {
  function renderStep2(onSaveSemesterWeeks = jest.fn<Promise<void>, [number]>(() => Promise.resolve())) {
    const onSaveStartDate = jest.fn<Promise<void>, [string]>(() => Promise.resolve());
    render(
      <Welcome
        capacity={15}
        courseCount={0}
        startDate="2026-09-01"
        onSaveStartDate={onSaveStartDate}
        semesterWeeks={15}
        onSaveSemesterWeeks={onSaveSemesterWeeks}
        onSaveHours={jest.fn(() => Promise.resolve())}
        onAddCourse={jest.fn()}
        onClose={jest.fn()}
        today={new Date(2026, 11, 30, 12)}
      />
    );
    fireEvent.press(screen.getByTestId('welcome-next'));
    return { onSaveSemesterWeeks, onSaveStartDate };
  }

  it('saves a new length with the start date and moves on', async () => {
    const { onSaveSemesterWeeks, onSaveStartDate } = renderStep2();
    fireEvent.changeText(screen.getByTestId('welcome-weeks'), '20');
    expect(screen.getByTestId('welcome-start-week')).toHaveTextContent(/That makes this week 18\./);
    fireEvent.press(screen.getByTestId('welcome-save-start'));
    await waitFor(() => expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
    expect(onSaveSemesterWeeks).toHaveBeenCalledWith(20);
    expect(onSaveStartDate).not.toHaveBeenCalled(); // the same date
  });

  it('moves on without saving when the length did not change', async () => {
    const { onSaveSemesterWeeks } = renderStep2();
    fireEvent.press(screen.getByTestId('welcome-save-start'));
    await waitFor(() => expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
    expect(onSaveSemesterWeeks).not.toHaveBeenCalled();
  });

  it('stays on step 2 for a length outside 1 to 30, or one that could not be saved', async () => {
    const failing = jest.fn<Promise<void>, [number]>(() => Promise.reject(new Error('offline')));
    renderStep2(failing);
    fireEvent.changeText(screen.getByTestId('welcome-weeks'), '0');
    fireEvent.press(screen.getByTestId('welcome-save-start'));
    expect(screen.getByTestId('welcome-start-problem')).toHaveTextContent('Enter whole weeks from 1 to 30.');

    fireEvent.changeText(screen.getByTestId('welcome-weeks'), '12');
    fireEvent.press(screen.getByTestId('welcome-save-start'));
    expect(await screen.findByText('Could not save. Your semester is still 15 weeks.')).toBeTruthy();
    expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 2 of 4');
  });
});

describe('saveSemesterWeeks', () => {
  const originalFetch = globalThis.fetch;
  const mockFetch = jest.fn();
  beforeEach(() => { globalThis.fetch = mockFetch; mockFetch.mockReset(); setRequestAuth(null); });
  afterAll(() => { globalThis.fetch = originalFetch; });

  it('sends the length to PATCH /semester and returns what the server kept', async () => {
    mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ ...wallSemester, semesterWeeks: 12 }) });
    await expect(saveSemesterWeeks(12)).resolves.toBe(12);
    expect(mockFetch.mock.calls[0][0]).toMatch(/\/semester$/);
    expect(mockFetch.mock.calls[0][1]).toMatchObject({ method: 'PATCH', body: JSON.stringify({ semesterWeeks: 12 }) });
  });

  it('rejects with the server\'s message', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: 'semesterWeeks must be a whole number of weeks from 1 to 30' }) });
    await expect(saveSemesterWeeks(31)).rejects.toThrow('semesterWeeks must be a whole number of weeks from 1 to 30');
  });
});
