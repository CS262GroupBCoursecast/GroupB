import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import SemesterScreen from '../app/(tabs)/index';
import WeekScreen from '../app/(tabs)/week';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

beforeEach(() => mockPush.mockReset());

/** Both screens under one provider, which is how the app runs them. */
function renderApp() {
  return render(
    <SemesterProvider initial={wallSemester}>
      <SemesterScreen />
      <WeekScreen />
    </SemesterProvider>
  );
}

const postRow = () => within(screen.getByTestId('row-post'));

/** Saving keeps the hours first (US-44), so wait for it to finish. */
async function addEstimate(text: string) {
  fireEvent.press(screen.getByTestId('estimate-open-post'));
  fireEvent.changeText(screen.getByTestId('estimate-input-post'), text);
  fireEvent.press(screen.getByTestId('estimate-save-post'));
  await act(async () => {});
}

describe('US-13: keep tasks that do not have an estimated number of hours', () => {
  it('lists a task with no estimate, offering to add one', () => {
    renderApp();
    expect(postRow().getByText('Discussion post')).toBeTruthy();
    expect(screen.getByLabelText('Add estimate for Discussion post')).toBeTruthy();
  });

  it('puts no hours in the forecast for it', () => {
    renderApp();
    // Week 3 holds only the unestimated post, so it stays at zero.
    expect(screen.getByLabelText('Week 3, 0 hours')).toBeTruthy();
  });

  it('only offers an estimate on tasks that do not have one', () => {
    renderApp();
    expect(screen.queryByLabelText('Add estimate for Midterm')).toBeNull();
    expect(screen.queryByLabelText('Edit estimate for Midterm')).toBeNull();
  });
});

describe('US-12: include an estimated number of hours on a task', () => {
  it('shows the estimate on the task once it is saved', async () => {
    renderApp();
    await addEstimate('3');
    expect(postRow().getByText('3 hrs')).toBeTruthy();
  });

  it('stops offering to add one once it has one', async () => {
    renderApp();
    await addEstimate('3');
    expect(screen.queryByLabelText('Add estimate for Discussion post')).toBeNull();
  });

  it('adds the hours to the forecast on both screens', async () => {
    renderApp();
    await addEstimate('3');
    expect(screen.getByTestId('week-hours')).toHaveTextContent(/3 \/ 10 hrs/);
    expect(screen.getByLabelText('Week 3, 3 hours')).toBeTruthy();
  });

  // TJ's bug list: after Add estimate, tapping the box opened the assignment's
  // details instead of letting the student type.
  it('lets the student tap into the hours box without opening the details', () => {
    renderApp();
    fireEvent.press(screen.getByTestId('estimate-open-post'));
    expect(mockPush).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('estimate-input-post'));
    fireEvent(screen.getByTestId('estimate-input-post'), 'focus');
    expect(mockPush).not.toHaveBeenCalled();
    // The box is not inside the area that opens the details at all.
    expect(within(screen.getByTestId('open-post')).queryByTestId('estimate-input-post')).toBeNull();
  });

  it('still opens the details from the title', () => {
    renderApp();
    fireEvent.press(postRow().getByText('Discussion post'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: 'post' } });
  });

  it('accepts half hours', async () => {
    renderApp();
    await addEstimate('2.5');
    expect(postRow().getByText('2.5 hrs')).toBeTruthy();
  });

  it('rejects text that is not a number, and saves nothing', async () => {
    renderApp();
    await addEstimate('lots');
    expect(screen.getByTestId('estimate-error-post')).toBeTruthy();
    expect(screen.getByLabelText('Week 3, 0 hours')).toBeTruthy();
  });

  it('rejects zero and absurdly large estimates', async () => {
    renderApp();
    await addEstimate('0');
    expect(screen.getByTestId('estimate-error-post')).toBeTruthy();

    fireEvent.changeText(screen.getByTestId('estimate-input-post'), '500');
    fireEvent.press(screen.getByTestId('estimate-save-post'));
    expect(screen.getByTestId('estimate-error-post')).toBeTruthy();
  });

  it('leaves the task unestimated when the field is left blank', async () => {
    renderApp();
    await addEstimate('');
    expect(screen.getByLabelText('Add estimate for Discussion post')).toBeTruthy();
  });

  it('leaves the task unestimated when cancelled', () => {
    renderApp();
    fireEvent.press(screen.getByTestId('estimate-open-post'));
    fireEvent.changeText(screen.getByTestId('estimate-input-post'), '9');
    fireEvent.press(screen.getByTestId('estimate-cancel-post'));
    expect(screen.getByLabelText('Add estimate for Discussion post')).toBeTruthy();
    expect(screen.getByLabelText('Week 3, 0 hours')).toBeTruthy();
  });
});
