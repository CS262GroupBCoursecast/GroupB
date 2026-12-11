import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import { SAVED_MS } from '../components/Busy';
import { CalendarChanges } from '../components/CalendarChanges';
import { CapacityEditor } from '../components/CapacityEditor';
import { CheckinCard } from '../components/CheckinCard';
import { LoadingView } from '../components/ServerStatus';
import { TaskRow } from '../components/TaskRow';
import { WeekHoursEditor } from '../components/WeekHoursEditor';
import { answerCheckin, settleCalendarChanges } from '../lib/api';
import { wallSemester } from '../testing/fixtures';

/**
 * #308: every save shows that it is working (moving bars beside the
 * button's words) and when it is done ("Saved", or the screen moving on).
 */

jest.mock('../lib/api', () => ({
  answerCheckin: jest.fn(),
  settleCalendarChanges: jest.fn(),
}));
const mockAnswer = jest.mocked(answerCheckin);
const mockSettle = jest.mocked(settleCalendarChanges);

/** The bars are hidden from screen readers, so queries have to ask for them. */
const hidden = { includeHiddenElements: true };

/** A promise the test resolves or rejects when it chooses. */
function pending<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

afterEach(() => {
  jest.useRealTimers();
});

describe('weekly hours (US-32)', () => {
  it('moves while saving, then says Saved for a moment', async () => {
    jest.useFakeTimers();
    const save = pending();
    render(<CapacityEditor capacity={15} onSave={() => save.promise} />);

    fireEvent.press(screen.getByTestId('capacity-change'));
    fireEvent.changeText(screen.getByTestId('capacity-input'), '20');
    fireEvent.press(screen.getByTestId('capacity-save'));

    const button = screen.getByTestId('capacity-save');
    expect(within(button).getByText('Saving…')).toBeTruthy();
    expect(within(button).getByTestId('busy-bars', hidden)).toBeTruthy();

    await act(async () => save.resolve());

    expect(screen.queryByTestId('capacity-editor')).toBeNull();
    expect(screen.getByTestId('capacity-saved')).toBeTruthy();
    expect(screen.getByText('Saved')).toBeTruthy();

    act(() => jest.advanceTimersByTime(SAVED_MS));
    expect(screen.queryByTestId('capacity-saved')).toBeNull();
  });

  it('does not say Saved when the save failed', async () => {
    render(<CapacityEditor capacity={15} onSave={() => Promise.reject(new Error('down'))} />);

    fireEvent.press(screen.getByTestId('capacity-change'));
    fireEvent.changeText(screen.getByTestId('capacity-input'), '20');
    await act(async () => fireEvent.press(screen.getByTestId('capacity-save')));

    expect(screen.getByTestId('capacity-problem')).toBeTruthy();
    expect(screen.queryByTestId('capacity-saved')).toBeNull();
    expect(within(screen.getByTestId('capacity-save')).getByText('Save')).toBeTruthy();
  });
});

describe("one week's hours (#148)", () => {
  it('moves while saving, then says Saved', async () => {
    const save = pending();
    render(<WeekHoursEditor week={4} weeklyCapacity={15} ownHours={null} onSave={() => save.promise} />);

    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    fireEvent.changeText(screen.getByTestId('own-week-hours-input'), '8');
    fireEvent.press(screen.getByTestId('own-week-hours-save'));

    expect(within(screen.getByTestId('own-week-hours-save')).getByText('Saving…')).toBeTruthy();

    await act(async () => save.resolve());

    expect(screen.getByTestId('own-week-hours-saved')).toBeTruthy();
  });

  it('moves on Go back to the hours a week while that saves', async () => {
    const save = pending();
    render(<WeekHoursEditor week={4} weeklyCapacity={15} ownHours={8} onSave={() => save.promise} />);

    fireEvent.press(screen.getByTestId('own-week-hours-clear'));

    const button = screen.getByTestId('own-week-hours-clear');
    expect(within(button).getByText('Saving…')).toBeTruthy();
    expect(within(button).getByTestId('busy-bars', hidden)).toBeTruthy();

    await act(async () => save.resolve());
    expect(screen.getByTestId('own-week-hours-saved')).toBeTruthy();
  });
});

describe('the check-in question (#155)', () => {
  const question = { courseId: 'c1', code: 'CS 262', text: 'Still on schedule?', reason: null };

  it('moves only on the answer that was tapped', async () => {
    const sent = pending<never[]>();
    mockAnswer.mockReset().mockReturnValue(sent.promise);
    const onClose = jest.fn();
    render(<CheckinCard question={question} tasks={[]} onSaved={jest.fn()} onClose={onClose} />);

    fireEvent.press(screen.getByTestId('checkin-yes'));

    expect(within(screen.getByTestId('checkin-yes')).getByText('Saving…')).toBeTruthy();
    expect(within(screen.getByTestId('checkin-changed')).queryByText('Saving…')).toBeNull();

    await act(async () => sent.resolve([]));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('changes in Moodle (#166)', () => {
  const changes = [
    { kind: 'moved' as const, eventId: 'e1', taskId: 't1', title: 'Midterm', fromWeek: 6, toWeek: 7 },
    { kind: 'removed' as const, eventId: 'e2', taskId: 't2', title: 'Paper', week: 7 },
  ];

  it('moves only on the button that was tapped, and the change goes when it is saved', async () => {
    const settled = pending<{ tasks: never[]; removedTaskIds: string[] }>();
    mockSettle.mockReset().mockReturnValue(settled.promise);
    render(<CalendarChanges changes={changes} onSettled={jest.fn()} />);

    fireEvent.press(screen.getByLabelText('Keep Paper as it is'));

    expect(within(screen.getByLabelText('Keep Paper as it is')).getByText('Saving…')).toBeTruthy();
    expect(within(screen.getByLabelText('Keep Midterm as it is')).getByText('Keep mine')).toBeTruthy();
    expect(screen.getByText('Accept all 2')).toBeTruthy();

    await act(async () => settled.resolve({ tasks: [], removedTaskIds: [] }));
    expect(screen.queryByTestId('calendar-change-e2')).toBeNull();
  });
});

describe("a task row's Done button (US-45)", () => {
  const task = wallSemester.tasks[0];
  const row = (savingDone: boolean) => (
    <TaskRow task={task} courseCode="CS 262" overdueSince={null} startNow={false}
      onDone={jest.fn()} onEstimate={jest.fn()} savingDone={savingDone} />
  );

  it('shows moving bars in place of the tick while it saves', () => {
    const result = render(row(true));
    expect(screen.getByTestId(`done-busy-${task.id}`, hidden)).toBeTruthy();

    result.rerender(row(false));
    expect(screen.queryByTestId(`done-busy-${task.id}`, hidden)).toBeNull();
  });
});

describe('loading the semester', () => {
  it('shows the moving panel with what it is doing', () => {
    render(<LoadingView />);

    const panel = screen.getByTestId('loading');
    expect(panel.props.accessibilityRole).toBe('progressbar');
    expect(panel.props.accessibilityLabel).toBe('Loading your semester');
  });
});
