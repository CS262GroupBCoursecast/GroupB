import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { QUICK_HOURS, REPEAT_MS, stepHours } from '../components/HoursPicker';
import { startDateSummary, Welcome } from '../components/Welcome';

// The native picker has no jest build; pressing this stands in for choosing
// Tuesday 2026-09-01.
jest.mock('@react-native-community/datetimepicker', () => {
  const React = jest.requireActual('react');
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ onChange }: { onChange: (event: { type: string }, date: Date) => void }) =>
      React.createElement(
        Pressable,
        { testID: 'mock-date-picker', onPress: () => onChange({ type: 'set' }, new Date(2026, 8, 1, 23, 45)) },
        React.createElement(Text, null, 'Pick a date')
      ),
  };
});

/**
 * #307 and #306: Back between the welcome's steps, the progress bar, what the
 * start date means, the hours picker and the step 4 tiles. The steps
 * themselves are in welcome.test.tsx.
 */
const TODAY = new Date('2026-12-08T12:00:00Z');

function renderWelcome({
  capacity = 15,
  courseCount = 0,
  onTrySample,
  loadingSample = false,
  sampleError = null,
}: {
  capacity?: number;
  courseCount?: number;
  onTrySample?: () => void;
  loadingSample?: boolean;
  sampleError?: string | null;
} = {}) {
  const onSaveHours = jest.fn<Promise<void>, [number]>(() => Promise.resolve());
  const onSaveStartDate = jest.fn<Promise<void>, [string]>(() => Promise.resolve());
  render(
    <Welcome
      capacity={capacity}
      courseCount={courseCount}
      startDate={null}
      onSaveStartDate={onSaveStartDate}
      onSaveHours={onSaveHours}
      onAddCourse={jest.fn()}
      onLinkCalendar={jest.fn()}
      onAddSyllabus={jest.fn()}
      onTrySample={onTrySample}
      loadingSample={loadingSample}
      sampleError={sampleError}
      onClose={jest.fn()}
      today={TODAY}
    />
  );
  return { onSaveHours, onSaveStartDate };
}

const step = () => screen.getByTestId('welcome-step');

async function toHoursStep() {
  fireEvent.press(screen.getByTestId('welcome-next'));
  fireEvent.press(screen.getByTestId('semester-start-button'));
  fireEvent.press(screen.getByTestId('mock-date-picker'));
  fireEvent.press(screen.getByTestId('welcome-save-start'));
  await waitFor(() => expect(step()).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
}

describe('Back and progress (#307)', () => {
  it('shows progress as a bar a screen reader reads as the step', () => {
    renderWelcome();
    expect(step().props.accessibilityRole).toBe('progressbar');
    expect(step().props.accessibilityValue).toEqual({ min: 1, max: 4, now: 1 });
    fireEvent.press(screen.getByTestId('welcome-next'));
    expect(step().props.accessibilityValue).toEqual({ min: 1, max: 4, now: 2 });
  });

  it('has no Back on step 1, and Back on step 2 returns to it', () => {
    renderWelcome();
    expect(screen.queryByTestId('welcome-back')).toBeNull();
    fireEvent.press(screen.getByTestId('welcome-next'));
    fireEvent.press(screen.getByTestId('welcome-back'));
    expect(step()).toHaveProp('accessibilityLabel', 'Step 1 of 4');
  });

  it('keeps the chosen date when going back from the hours step', async () => {
    const { onSaveStartDate } = renderWelcome();
    await toHoursStep();
    fireEvent.press(screen.getByTestId('welcome-back'));

    expect(step()).toHaveProp('accessibilityLabel', 'Step 2 of 4');
    expect(screen.getByTestId('welcome-start-week')).toHaveTextContent(/Week 1 starts Monday/);
    fireEvent.press(screen.getByTestId('welcome-save-start'));
    await waitFor(() => expect(step()).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
    expect(onSaveStartDate).toHaveBeenLastCalledWith('2026-09-01');
  });

  it('keeps the typed hours when going back from step 4', async () => {
    renderWelcome();
    await toHoursStep();
    fireEvent.changeText(screen.getByTestId('welcome-hours'), '12');
    fireEvent.press(screen.getByTestId('welcome-save-hours'));
    await waitFor(() => expect(step()).toHaveProp('accessibilityLabel', 'Step 4 of 4'));

    fireEvent.press(screen.getByTestId('welcome-back'));
    expect(screen.getByTestId('welcome-hours').props.value).toBe('12');
  });

  it('clears a problem when going back', async () => {
    renderWelcome();
    await toHoursStep();
    fireEvent.changeText(screen.getByTestId('welcome-hours'), 'lots');
    fireEvent.press(screen.getByTestId('welcome-save-hours'));
    expect(screen.getByTestId('welcome-hours-problem')).toBeTruthy();

    fireEvent.press(screen.getByTestId('welcome-back'));
    fireEvent.press(screen.getByTestId('welcome-save-start'));
    await waitFor(() => expect(step()).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
    expect(screen.queryByTestId('welcome-hours-problem')).toBeNull();
  });
});

describe('the start date step (#307)', () => {
  it('says which Monday week 1 starts and which week today is', () => {
    renderWelcome();
    fireEvent.press(screen.getByTestId('welcome-next'));
    expect(screen.queryByTestId('welcome-start-week')).toBeNull();

    fireEvent.press(screen.getByTestId('semester-start-button'));
    fireEvent.press(screen.getByTestId('mock-date-picker'));

    // The day is in the phone's own format: Aug 31 or 31 Aug.
    expect(screen.getByTestId('welcome-start-week'))
      .toHaveTextContent(/Week 1 starts Monday, (Aug 31|31 Aug)\. That makes this week 15\.$/);
    // Usability test 2: on iPhone the calendar stays open until Done, so a
    // year the wheel picked by itself can be seen and put back.
    expect(screen.getByTestId('mock-date-picker')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Done choosing the date' }));
    expect(screen.queryByTestId('mock-date-picker')).toBeNull();
  });

  it('words a start date that is still to come, or long past', () => {
    expect(startDateSummary('2027-01-12', TODAY)).toMatch(/^Week 1 starts Monday, (Jan 11|11 Jan)\.$/);
    expect(startDateSummary('2026-01-12', TODAY)).toMatch(/^Week 1 starts Monday, (Jan 12|12 Jan)\. That is more than 15 weeks ago\.$/);
    expect(startDateSummary('not a date', TODAY)).toBeNull();
  });
});

describe('the hours step (#306)', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('asks how many hours the student sets aside', async () => {
    renderWelcome();
    await toHoursStep();
    expect(screen.getByText('How many hours a week do you set aside?')).toBeTruthy();
    expect(screen.getByText('hours a week')).toBeTruthy();
  });

  it('adds or takes away one hour per tap', async () => {
    renderWelcome({ capacity: 15 });
    await toHoursStep();

    fireEvent.press(screen.getByTestId('welcome-hours-more'));
    expect(screen.getByTestId('welcome-hours').props.value).toBe('16');

    fireEvent.press(screen.getByTestId('welcome-hours-fewer'));
    fireEvent.press(screen.getByTestId('welcome-hours-fewer'));
    expect(screen.getByTestId('welcome-hours').props.value).toBe('14');
  });

  it('keeps counting while plus is held, and stops when it is let go', async () => {
    renderWelcome({ capacity: 10 });
    await toHoursStep();
    jest.useFakeTimers();

    // Held past HOLD_DELAY_MS, the long press starts the count.
    fireEvent(screen.getByTestId('welcome-hours-more'), 'longPress');
    expect(screen.getByTestId('welcome-hours').props.value).toBe('11');

    // One tick at a time, as on a phone, where the screen redraws between repeats.
    act(() => jest.advanceTimersByTime(REPEAT_MS));
    act(() => jest.advanceTimersByTime(REPEAT_MS));
    act(() => jest.advanceTimersByTime(REPEAT_MS));
    expect(screen.getByTestId('welcome-hours').props.value).toBe('14');

    fireEvent(screen.getByTestId('welcome-hours-more'), 'pressOut');
    act(() => jest.advanceTimersByTime(10 * REPEAT_MS));
    expect(screen.getByTestId('welcome-hours').props.value).toBe('14');
  });

  it('offers 8, 10, 15 and 20 with one tap, marking the one chosen', async () => {
    const { onSaveHours } = renderWelcome({ capacity: 15 });
    await toHoursStep();
    expect(QUICK_HOURS).toEqual([8, 10, 15, 20]);
    expect(screen.getByTestId('welcome-hours-pick-15').props.accessibilityState.selected).toBe(true);

    fireEvent.press(screen.getByTestId('welcome-hours-pick-8'));
    expect(screen.getByTestId('welcome-hours').props.value).toBe('8');
    expect(screen.getByTestId('welcome-hours-pick-8').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('welcome-hours-pick-15').props.accessibilityState.selected).toBe(false);

    fireEvent.press(screen.getByTestId('welcome-save-hours'));
    await waitFor(() => expect(onSaveHours).toHaveBeenCalledWith(8));
  });

  it('keeps minus and plus inside 1 to 80, and counts from the saved hours when the box is not a number', () => {
    expect(stepHours('1', -1, 15)).toBe('1');
    expect(stepHours('80', 1, 15)).toBe('80');
    expect(stepHours('lots', 1, 15)).toBe('16');
    expect(stepHours('', -1, 15)).toBe('14');
  });

  it('ties the number to the dashed line on Forecast, without changing the note (#261)', async () => {
    renderWelcome();
    await toHoursStep();
    expect(screen.getByText('This is the dashed line on Forecast. Weeks above it are heavy.')).toBeTruthy();
    expect(screen.getByTestId('welcome-hours-note')).toHaveTextContent('Time outside class. You can change it anytime.');
  });
});

describe('step 4 tiles (#307)', () => {
  async function toStep4() {
    await toHoursStep();
    fireEvent.press(screen.getByTestId('welcome-save-hours'));
    await waitFor(() => expect(step()).toHaveProp('accessibilityLabel', 'Step 4 of 4'));
  }

  it('offers a sample semester to a student with no courses', async () => {
    const onTrySample = jest.fn();
    renderWelcome({ onTrySample });
    await toStep4();

    fireEvent.press(screen.getByTestId('welcome-try-sample'));
    expect(onTrySample).toHaveBeenCalledTimes(1);
  });

  it('lists Moodle first, then syllabus, course and sample', async () => {
    renderWelcome({ onTrySample: jest.fn() });
    await toStep4();
    const order = ['welcome-link-calendar', 'welcome-add-syllabus', 'welcome-add-course', 'welcome-try-sample']
      .map((id) => screen.getByTestId(id));
    const all = screen.getAllByRole('button').filter((button) => order.includes(button));
    expect(all).toEqual(order);
  });

  it('shows the sample loading, and its error', async () => {
    renderWelcome({ onTrySample: jest.fn(), loadingSample: true, sampleError: 'The server answered 500' });
    await toStep4();

    expect(screen.getByText('Loading sample semester')).toBeTruthy();
    expect(screen.getByTestId('welcome-try-sample').props.accessibilityState.busy).toBe(true);
    expect(screen.getByText('The server answered 500')).toBeTruthy();
  });

  it('does not offer the sample to a student who has courses', async () => {
    renderWelcome({ courseCount: 2, onTrySample: jest.fn() });
    await toStep4();
    expect(screen.queryByTestId('welcome-try-sample')).toBeNull();
    expect(screen.getByTestId('welcome-add-course')).toBeTruthy();
  });
});
