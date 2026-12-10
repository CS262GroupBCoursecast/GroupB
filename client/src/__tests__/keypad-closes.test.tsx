import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Keyboard } from 'react-native';
import TaskDetailScreen from '../app/task/[id]';
import { CapacityEditor } from '../components/CapacityEditor';
import { EstimateEditor } from '../components/EstimateEditor';
import { HoursReview } from '../components/HoursReview';
import { WeekHoursEditor } from '../components/WeekHoursEditor';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * Usability test 2: after typing hours, the number pad stayed over the screen
 * ("maybe auto click out?"). iPhone number pads have no return key, so every
 * Save next to a number box now closes the keypad itself.
 */
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'exam' }),
}));
jest.mock('../lib/api', () => ({
  fetchSemester: jest.fn(),
  fetchCheckinQuestion: jest.fn(async () => null),
  addReview: jest.fn(async () => ({})),
  updateTask: jest.fn(),
}));

let dismiss: jest.SpyInstance;
beforeEach(() => {
  dismiss = jest.spyOn(Keyboard, 'dismiss');
});
afterEach(() => dismiss.mockRestore());

const press = async (testID: string) => {
  await act(async () => {
    fireEvent.press(screen.getByTestId(testID));
  });
};

describe('Save closes the number pad', () => {
  it('on an assignment\'s details', async () => {
    render(<SemesterProvider initial={wallSemester}><TaskDetailScreen /></SemesterProvider>);
    fireEvent.changeText(screen.getByTestId('task-hours-input'), '9');
    await press('task-save');
    expect(dismiss).toHaveBeenCalled();
  });

  it('even when what was typed is refused, so the message can be seen', async () => {
    render(<SemesterProvider initial={wallSemester}><TaskDetailScreen /></SemesterProvider>);
    fireEvent.changeText(screen.getByTestId('task-hours-input'), '500');
    await press('task-save');
    expect(dismiss).toHaveBeenCalled();
    expect(screen.getByTestId('task-problem')).toBeTruthy();
  });

  it('for the hours it took', async () => {
    const task = wallSemester.tasks.find((t) => t.id === 'exam')!;
    render(<HoursReview task={task} onClose={jest.fn()} />);
    fireEvent.changeText(screen.getByTestId('hours-review-input'), '3');
    await press('hours-review-save');
    expect(dismiss).toHaveBeenCalled();
  });

  it('for an estimate on a row', async () => {
    render(<EstimateEditor taskId="post" title="Discussion post" onSave={jest.fn(async () => {})} />);
    fireEvent.press(screen.getByTestId('estimate-open-post'));
    fireEvent.changeText(screen.getByTestId('estimate-input-post'), '2');
    await press('estimate-save-post');
    expect(dismiss).toHaveBeenCalled();
  });

  it('for one week\'s own hours', async () => {
    render(<WeekHoursEditor week={5} weeklyCapacity={15} ownHours={null} onSave={jest.fn(async () => {})} />);
    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    fireEvent.changeText(screen.getByTestId('own-week-hours-input'), '10');
    await press('own-week-hours-save');
    expect(dismiss).toHaveBeenCalled();
  });

  it('for the hours set aside each week', async () => {
    render(<CapacityEditor capacity={15} onSave={jest.fn(async () => {})} />);
    fireEvent.press(screen.getByTestId('capacity-change'));
    fireEvent.changeText(screen.getByTestId('capacity-input'), '12');
    await press('capacity-save');
    expect(dismiss).toHaveBeenCalled();
  });
});
