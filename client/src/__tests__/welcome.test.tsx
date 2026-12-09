import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Welcome } from '../components/Welcome';

// The native picker has no jest build; pressing this stands in for choosing
// Wednesday 2026-09-02.
jest.mock('@react-native-community/datetimepicker', () => {
  const React = jest.requireActual('react');
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ onChange, value }: { value: Date; onChange: (event: { type: string }, date: Date) => void }) =>
      React.createElement(
        Pressable,
        { testID: 'mock-date-picker', onPress: () => onChange({ type: 'set' }, new Date(2026, 8, 2, 23, 45)) },
        React.createElement(Text, null, value.toDateString())
      ),
  };
});

/**
 * US-47 (#162): the welcome's four steps on their own. Where it opens, and
 * that it opens only once, is in first-run.test.tsx. The start date is #259.
 */
function renderWelcome(capacity = 15, courseCount = 0, startDate: string | null = null, requireStartDate = false, initialStep: 1 | 2 = 1) {
  const onSaveHours = jest.fn<Promise<void>, [number]>(() => Promise.resolve());
  const onSaveStartDate = jest.fn<Promise<void>, [string]>(() => Promise.resolve());
  const onAddCourse = jest.fn();
  const onClose = jest.fn();
  render(
    <Welcome
      capacity={capacity}
      courseCount={courseCount}
      startDate={startDate}
      onSaveStartDate={onSaveStartDate}
      requireStartDate={requireStartDate}
      initialStep={initialStep}
      onSaveHours={onSaveHours}
      onAddCourse={onAddCourse}
      onClose={onClose}
    />
  );
  return { onSaveHours, onSaveStartDate, onAddCourse, onClose };
}

/** Picks a date on step 2 and moves to the hours step. */
async function passStartDate() {
  fireEvent.press(screen.getByTestId('semester-start-button'));
  fireEvent.press(screen.getByTestId('mock-date-picker'));
  fireEvent.press(screen.getByTestId('welcome-save-start'));
  await waitFor(() => expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
}

describe('The welcome (US-47)', () => {
  it('opens on step 1, saying what the app does', () => {
    renderWelcome();
    expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 1 of 4');
    expect(screen.getByText('Plan your weeks before they get heavy')).toBeTruthy();
  });

  it('can be skipped from the first step', () => {
    const { onClose, onSaveHours } = renderWelcome();
    fireEvent.press(screen.getByTestId('welcome-skip'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSaveHours).not.toHaveBeenCalled();
  });

  it('explains the semester start date for students joining mid-semester on step 2 (#303)', () => {
    renderWelcome();
    fireEvent.press(screen.getByTestId('welcome-next'));
    expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 2 of 4');
    expect(screen.getByText('Set your semester start date')).toBeTruthy();
    expect(screen.getByTestId('welcome-start-note')).toHaveTextContent(
      'Already in the semester? Choose the first day of classes. Week 1 begins on the Monday of that week. The app counts the weeks from there.'
    );
  });

  it('opens the native picker on the saved local calendar day', () => {
    renderWelcome(15, 0, '2026-09-02');
    fireEvent.press(screen.getByTestId('welcome-next'));
    fireEvent.press(screen.getByTestId('semester-start-button'));
    expect(screen.getByTestId('mock-date-picker')).toHaveTextContent(new Date(2026, 8, 2).toDateString());
  });

  it('saves the chosen date and moves on to the hours step', async () => {
    const { onSaveStartDate } = renderWelcome();
    fireEvent.press(screen.getByTestId('welcome-next'));
    fireEvent.press(screen.getByTestId('semester-start-button'));
    fireEvent.press(screen.getByTestId('mock-date-picker'));
    fireEvent.press(screen.getByTestId('welcome-save-start'));

    await waitFor(() => expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
    expect(onSaveStartDate).toHaveBeenCalledWith('2026-09-02');
  });

  it('moves on without saving when the date did not change', async () => {
    const { onSaveStartDate } = renderWelcome(15, 0, '2026-09-02');
    fireEvent.press(screen.getByTestId('welcome-next'));
    fireEvent.press(screen.getByTestId('welcome-save-start'));

    await waitFor(() => expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 3 of 4'));
    expect(onSaveStartDate).not.toHaveBeenCalled();
  });

  it('stays on step 2 when the date could not be saved', async () => {
    const { onSaveStartDate } = renderWelcome();
    onSaveStartDate.mockRejectedValueOnce(new Error('offline'));
    fireEvent.press(screen.getByTestId('welcome-next'));
    fireEvent.press(screen.getByTestId('semester-start-button'));
    fireEvent.press(screen.getByTestId('mock-date-picker'));
    fireEvent.press(screen.getByTestId('welcome-save-start'));

    expect(await screen.findByText('Could not save. Your semester start date is unchanged.')).toBeTruthy();
    expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 2 of 4');
  });

  it('will not leave step 2 without a date right after sign-up', () => {
    renderWelcome(15, 0, null, true);
    fireEvent.press(screen.getByTestId('welcome-next'));
    fireEvent.press(screen.getByTestId('welcome-save-start'));

    expect(screen.getByTestId('welcome-start-problem')).toHaveTextContent('Choose the day your semester starts.');
    expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 2 of 4');
  });

  it('hides Skip on the required start-date step, but keeps it on the others', () => {
    renderWelcome(15, 0, null, true);
    expect(screen.getByTestId('welcome-skip')).toBeTruthy();
    fireEvent.press(screen.getByTestId('welcome-next'));
    expect(screen.queryByTestId('welcome-skip')).toBeNull();
  });

  it('asks for the hours a week on step 3, starting from the hours the student has now', async () => {
    renderWelcome(15);
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    expect(screen.getByTestId('welcome-hours').props.value).toBe('15');
  });

  it('explains the hours in plain words a new student knows (#261)', async () => {
    renderWelcome(15);
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    const note = screen.getByTestId('welcome-hours-note');
    expect(note).toHaveTextContent('Time outside class. You can change it anytime.');
    // Not our own terms, and not a screen the student has not seen yet.
    expect(note).not.toHaveTextContent(/allocated|Forecast/);
  });

  it('keeps the new hours and moves on to step 4', async () => {
    const { onSaveHours } = renderWelcome(15);
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    fireEvent.changeText(screen.getByTestId('welcome-hours'), '20');
    fireEvent.press(screen.getByTestId('welcome-save-hours'));

    await waitFor(() => expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 4 of 4'));
    expect(onSaveHours).toHaveBeenCalledWith(20);
  });

  it('moves on without saving when the hours did not change', async () => {
    const { onSaveHours } = renderWelcome(15);
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    fireEvent.press(screen.getByTestId('welcome-save-hours'));

    await waitFor(() => expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 4 of 4'));
    expect(onSaveHours).not.toHaveBeenCalled();
  });

  it('stays on step 3 and says why when the hours are not whole hours in range', async () => {
    const { onSaveHours } = renderWelcome();
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    fireEvent.changeText(screen.getByTestId('welcome-hours'), 'lots');
    fireEvent.press(screen.getByTestId('welcome-save-hours'));

    expect(screen.getByTestId('welcome-hours-problem')).toHaveTextContent(/Enter whole hours/);
    expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 3 of 4');
    expect(onSaveHours).not.toHaveBeenCalled();
  });

  it('stays on step 3 when the hours could not be saved', async () => {
    const { onSaveHours } = renderWelcome(15);
    onSaveHours.mockRejectedValueOnce(new Error('offline'));
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    fireEvent.changeText(screen.getByTestId('welcome-hours'), '20');
    fireEvent.press(screen.getByTestId('welcome-save-hours'));

    expect(await screen.findByText('Could not save. Your hours are still 15.')).toBeTruthy();
    expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 3 of 4');
  });

  it('points to Add a course on step 4, or lets the student leave for later', async () => {
    const { onAddCourse, onClose } = renderWelcome(15);
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    fireEvent.press(screen.getByTestId('welcome-save-hours'));
    await screen.findByTestId('welcome-add-course');

    expect(screen.queryByTestId('welcome-skip')).toBeNull();
    fireEvent.press(screen.getByTestId('welcome-add-course'));
    expect(onAddCourse).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('welcome-later'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks for a first course on step 4 when the student has none', async () => {
    renderWelcome(15, 0);
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    fireEvent.press(screen.getByTestId('welcome-save-hours'));
    expect(await screen.findByText('Add your first course')).toBeTruthy();
  });

  // TJ's bug list: opened again from ?, step 4 still said "Add your first course"
  // to a student who already had courses.
  it('does not ask for a first course on step 4 when the student already has courses', async () => {
    renderWelcome(15, 2);
    fireEvent.press(screen.getByTestId('welcome-next'));
    await passStartDate();
    fireEvent.press(screen.getByTestId('welcome-save-hours'));
    expect(await screen.findByText('Add another course')).toBeTruthy();
    expect(screen.queryByText('Add your first course')).toBeNull();
    expect(screen.getByText(/You have 2 courses\./)).toBeTruthy();
  });
});


it('explains Forecast on the first welcome step', () => {
  renderWelcome();
  expect(screen.getByText(/Forecast shows your upcoming workload/)).toBeTruthy();
  expect(screen.queryAllByText(/allocated/i)).toHaveLength(0);
});

describe('welcome starting options (#279)', () => {
  it('offers Moodle, syllabus and course options to new students', async () => {
    const onLinkCalendar = jest.fn();
    const onAddSyllabus = jest.fn();
    const onAddCourse = jest.fn();

    render(
      <Welcome
        capacity={15}
        courseCount={0}
        startDate="2026-09-02"
        onSaveStartDate={jest.fn().mockResolvedValue(undefined)}
        onSaveHours={jest.fn().mockResolvedValue(undefined)}
        onLinkCalendar={onLinkCalendar}
        onAddSyllabus={onAddSyllabus}
        onAddCourse={onAddCourse}
        onClose={jest.fn()}
      />
    );

    fireEvent.press(screen.getByTestId('welcome-next'));
    fireEvent.press(screen.getByTestId('welcome-save-start'));
    await screen.findByTestId('welcome-save-hours');
    fireEvent.press(screen.getByTestId('welcome-save-hours'));

    fireEvent.press(await screen.findByTestId('welcome-link-calendar'));
    expect(onLinkCalendar).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('welcome-add-syllabus'));
    expect(onAddSyllabus).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('welcome-add-course'));
    expect(onAddCourse).toHaveBeenCalledTimes(1);
  });
});


test('a new semester opens directly on its required start date step', async () => {
  const { onSaveStartDate } = renderWelcome(23, 0, null, true, 2);
  expect(screen.getByTestId('welcome-step')).toHaveProp('accessibilityLabel', 'Step 2 of 4');
  expect(screen.getByText('Set your semester start date')).toBeTruthy();
  expect(screen.queryByTestId('welcome-skip')).toBeNull();
  fireEvent.press(screen.getByTestId('welcome-save-start'));
  expect(onSaveStartDate).not.toHaveBeenCalled();
  expect(screen.getByTestId('welcome-start-problem')).toBeTruthy();
  await passStartDate();
  expect(onSaveStartDate).toHaveBeenCalledTimes(1);
});
