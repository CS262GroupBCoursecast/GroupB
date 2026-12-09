import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import WeekScreen from '../app/(tabs)/week';
import TaskDetailScreen from '../app/task/[id]';
import { TaskRow } from '../components/TaskRow';
import { WeekStrip } from '../components/WeekStrip';
import { fetchSemester, updateTask } from '../lib/api';
import { Semester } from '../lib/types';
import { weeklyLoad } from '../lib/workload';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * US-44 (#159): tapping an assignment opens its details, where its hours can
 * be changed. The new hours are saved on the server (PATCH /tasks/:id) before
 * the forecast uses them.
 */

const mockPush = jest.fn();
let mockParams: { id?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams,
}));

// No server in these tests: the calls the screens make are fakes.
jest.mock('../lib/api', () => ({
  addReview: jest.fn(),
  fetchSemester: jest.fn(),
  fetchCheckinQuestion: jest.fn(async () => null),
  updateTask: jest.fn(),
}));
const mockFetchSemester = jest.mocked(fetchSemester);
const mockUpdateTask = jest.mocked(updateTask);

jest.setTimeout(30000);

beforeEach(() => {
  mockPush.mockClear();
  mockFetchSemester.mockReset();
  mockUpdateTask.mockReset();
  mockParams = {};
});

/** The Forecast strip, drawn from the same store, so a test can see the forecast change. */
function Strip() {
  const { semester } = useSemester();
  return (
    <WeekStrip
      loads={weeklyLoad(semester.tasks)}
      capacity={semester.weeklyCapacity}
      currentWeek={semester.currentWeek}
      selectedWeek={semester.currentWeek}
      wallWeek={null}
      onSelectWeek={jest.fn()}
    />
  );
}

/** The details of one task, with the strip beside them, on this device only (no server). */
function renderDetail(id: string, semester: Semester = wallSemester) {
  mockParams = { id };
  return render(
    <SemesterProvider initial={semester}>
      <TaskDetailScreen />
      <Strip />
    </SemesterProvider>
  );
}

/** The same, with the semester loaded from the (fake) server. */
async function renderDetailFromServer(id: string, semester: Semester = wallSemester) {
  mockParams = { id };
  mockFetchSemester.mockResolvedValue(semester);
  render(
    <SemesterProvider>
      <TaskDetailScreen />
      <Strip />
    </SemesterProvider>
  );
  await screen.findByTestId('task-title');
}

/** Types into one box of the edit card. */
const typeIn = (box: 'week' | 'hours', text: string) =>
  fireEvent.changeText(screen.getByTestId(`task-${box}-input`), text);
const typeHours = (text: string) => typeIn('hours', text);
const pressSave = () => fireEvent.press(screen.getByRole('button', { name: /^Save changes to/ }));

describe('the row opens the details', () => {
  function renderWeek() {
    render(
      <SemesterProvider initial={wallSemester}>
        <WeekScreen />
      </SemesterProvider>
    );
  }

  it('opens the task tapped, by its id', () => {
    renderWeek();
    fireEvent.press(screen.getByTestId('open-post'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: 'post' } });
  });

  it('can be opened by a screen reader through the title', () => {
    renderWeek();
    fireEvent.press(screen.getByRole('button', { name: 'Discussion post, CS 262' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: 'post' } });
  });

  it('still ticks a task off from the row, without opening it', async () => {
    renderWeek();
    await act(async () => { fireEvent.press(screen.getByRole('checkbox', { name: 'Mark Discussion post done' })); });
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText('Marked done')).toBeTruthy();
  });

  it('still adds an estimate from the row, without opening it', () => {
    renderWeek();
    fireEvent.press(screen.getByRole('button', { name: 'Add estimate for Discussion post' }));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Estimated hours for Discussion post')).toBeTruthy();
  });

  it('does not open when no one asked it to', () => {
    render(
      <TaskRow
        task={wallSemester.tasks[0]}
        courseCode="CS 262"
        overdueSince={null}
        startNow={false}
        onDone={jest.fn()}
        onEstimate={jest.fn()}
      />
    );
    expect(screen.queryByRole('button', { name: 'Big project, CS 262' })).toBeNull();
  });
});

describe('what the details show', () => {
  it('shows the title, the course, the due week and the hours', () => {
    renderDetail('exam');
    expect(screen.getByTestId('task-title')).toHaveTextContent('Midterm');
    expect(screen.getByText('MATH 251 · Linear Algebra')).toBeTruthy();
    expect(screen.getByLabelText('Due: Week 6')).toBeTruthy();
    expect(screen.getByLabelText('Estimated hours: 8 hours')).toBeTruthy();
    expect(screen.getByLabelText('Status: To do')).toBeTruthy();
  });

  it('shows the weeks a long task is worked on', () => {
    renderDetail('proj');
    expect(screen.getByLabelText('Worked on: Weeks 5–6')).toBeTruthy();
  });

  it('leaves out "worked on" for a task done in one week', () => {
    renderDetail('exam');
    expect(screen.queryByTestId('task-spread')).toBeNull();
  });

  it('says a task has no hours yet, and leaves the box empty', () => {
    renderDetail('post');
    expect(screen.getByLabelText('Estimated hours: Not set yet')).toBeTruthy();
    expect(screen.getByTestId('task-hours-input').props.value).toBe('');
  });

  it('starts the box at the hours the task has', () => {
    renderDetail('exam');
    expect(screen.getByTestId('task-hours-input').props.value).toBe('8');
  });

  it('says when a task not done is past its week', () => {
    renderDetail('post', { ...wallSemester, currentWeek: 5 });
    expect(screen.getByLabelText('Due: Week 3 · overdue')).toBeTruthy();
  });

  it('does not call a finished task overdue', () => {
    renderDetail('gone', { ...wallSemester, currentWeek: 9 });
    expect(screen.getByLabelText('Due: Week 5')).toBeTruthy();
    expect(screen.getByLabelText('Status: Done')).toBeTruthy();
  });

  it('shows an assigned or inferred kind of work', () => {
    const withKind: Semester = {
      ...wallSemester,
      tasks: wallSemester.tasks.map((t) => (t.id === 'exam' ? { ...t, category: 'exam' } : t)),
    };
    renderDetail('exam', withKind);
    expect(screen.getByLabelText('Kind: Exam')).toBeTruthy();
    screen.unmount();
    renderDetail('paper');
    expect(screen.getByLabelText('Kind: Writing')).toBeTruthy();
  });

  it('says so when the task is no longer there', () => {
    renderDetail('deleted');
    expect(screen.getByTestId('task-missing')).toHaveTextContent('This assignment is no longer in your semester.');
  });

  it('uses "1 hour", not "1 hours"', () => {
    const one: Semester = {
      ...wallSemester,
      tasks: wallSemester.tasks.map((t) => (t.id === 'exam' ? { ...t, estimatedHours: 1 } : t)),
    };
    renderDetail('exam', one);
    expect(screen.getByLabelText('Estimated hours: 1 hour')).toBeTruthy();
  });
});

describe('changing the hours', () => {
  it('uses the new hours everywhere once saved', async () => {
    renderDetail('exam');
    // Week 6 is Big project (10) + Midterm (8).
    expect(screen.getByLabelText('Week 6, 18 hours')).toBeTruthy();

    typeHours('12');
    pressSave();

    expect(await screen.findByTestId('task-saved')).toBeTruthy();
    expect(screen.getByLabelText('Estimated hours: 12 hours')).toBeTruthy();
    expect(screen.getByLabelText('Week 6, 22 hours')).toBeTruthy();
  });

  it('takes decimals', async () => {
    renderDetail('exam');
    typeHours('2.5');
    pressSave();
    expect(await screen.findByLabelText('Estimated hours: 2.5 hours')).toBeTruthy();
  });

  it('clears the hours when the box is left blank', async () => {
    renderDetail('exam');
    typeHours('');
    pressSave();
    expect(await screen.findByLabelText('Estimated hours: Not set yet')).toBeTruthy();
    expect(screen.getByLabelText('Week 6, 10 hours')).toBeTruthy();
  });

  it.each(['0', '-3', '101', 'abc', '3 hours'])('refuses %p and changes nothing', (text) => {
    renderDetail('exam');
    typeHours(text);
    pressSave();
    expect(screen.getByTestId('task-problem')).toHaveTextContent(
      'Enter hours more than 0 and up to 100, or leave them blank.'
    );
    expect(screen.getByLabelText('Estimated hours: 8 hours')).toBeTruthy();
    expect(screen.getByLabelText('Week 6, 18 hours')).toBeTruthy();
  });

  it('accepts the most there can be, 100', async () => {
    renderDetail('exam');
    typeHours('100');
    pressSave();
    expect(await screen.findByLabelText('Estimated hours: 100 hours')).toBeTruthy();
  });

  it('clears an old problem once the details are saved', async () => {
    renderDetail('exam');
    typeHours('abc');
    pressSave();
    typeHours('9');
    pressSave();
    expect(await screen.findByTestId('task-saved')).toBeTruthy();
    expect(screen.queryByTestId('task-problem')).toBeNull();
  });

  it('hides "Saved" again as soon as the student types', async () => {
    renderDetail('exam');
    typeHours('9');
    pressSave();
    await screen.findByTestId('task-saved');
    typeHours('10');
    expect(screen.queryByTestId('task-saved')).toBeNull();
  });
});

describe('changing the due week', () => {
  it('starts the box at the due week', () => {
    renderDetail('exam');
    expect(screen.getByTestId('task-week-input').props.value).toBe('6');
  });

  it('has no box for the title, which is left out for now', () => {
    renderDetail('exam');
    expect(screen.queryByTestId('task-title-input')).toBeNull();
    expect(screen.getByTestId('task-title')).toHaveTextContent('Midterm');
  });

  it('moves the assignment to another week, and the forecast with it', async () => {
    renderDetail('exam');
    typeIn('week', '8');
    pressSave();
    await screen.findByTestId('task-saved');
    expect(screen.getByLabelText('Due: Week 8')).toBeTruthy();
    expect(screen.getByLabelText('Week 6, 10 hours')).toBeTruthy();
    expect(screen.getByLabelText('Week 8, 8 hours')).toBeTruthy();
  });

  it('changes the week and the hours at once', async () => {
    renderDetail('exam');
    typeIn('week', '15');
    typeHours('20');
    pressSave();
    await screen.findByTestId('task-saved');
    expect(screen.getByLabelText('Due: Week 15')).toBeTruthy();
    expect(screen.getByLabelText('Week 15, 20 hours')).toBeTruthy();
  });

  it.each(['0', '16', '2.5', 'six', ''])('refuses week %p and changes nothing', (week) => {
    renderDetail('exam');
    typeIn('week', week);
    pressSave();
    expect(screen.getByTestId('task-problem')).toHaveTextContent('The due week must be a whole number from 1 to 15.');
    expect(screen.getByLabelText('Due: Week 6')).toBeTruthy();
  });

  it('saves nothing when one box is wrong, even if the other is right', () => {
    renderDetail('exam');
    typeHours('12');
    typeIn('week', '99');
    pressSave();
    expect(screen.getByLabelText('Estimated hours: 8 hours')).toBeTruthy();
  });
});

describe('saving on the server', () => {
  const midterm = wallSemester.tasks[1];

  it('saves the hours with PATCH /tasks/:id, then shows them', async () => {
    mockUpdateTask.mockResolvedValue({ ...midterm, estimatedHours: 12 });
    await renderDetailFromServer('exam');

    typeHours('12');
    pressSave();

    expect(await screen.findByTestId('task-saved')).toBeTruthy();
    expect(mockUpdateTask).toHaveBeenCalledWith('exam', { estimatedHours: 12 });
    expect(screen.getByLabelText('Week 6, 22 hours')).toBeTruthy();
  });

  it('sends only what changed', async () => {
    mockUpdateTask.mockResolvedValue({ ...midterm, dueWeek: 7 });
    await renderDetailFromServer('exam');

    typeIn('week', '7');
    pressSave();

    await screen.findByTestId('task-saved');
    expect(mockUpdateTask).toHaveBeenCalledWith('exam', { dueWeek: 7 });
  });

  it('uses what the server kept', async () => {
    mockUpdateTask.mockResolvedValue({ ...midterm, dueWeek: 7, estimatedHours: 11 });
    await renderDetailFromServer('exam');

    typeHours('12');
    pressSave();

    expect(await screen.findByLabelText('Estimated hours: 11 hours')).toBeTruthy();
    expect(screen.getByLabelText('Due: Week 7')).toBeTruthy();
  });

  it('sends null to clear the hours', async () => {
    mockUpdateTask.mockResolvedValue({ ...midterm, estimatedHours: null });
    await renderDetailFromServer('exam');

    typeHours('');
    pressSave();

    expect(await screen.findByLabelText('Estimated hours: Not set yet')).toBeTruthy();
    expect(mockUpdateTask).toHaveBeenCalledWith('exam', { estimatedHours: null });
  });

  it('changes nothing, and says why, when saving fails', async () => {
    mockUpdateTask.mockRejectedValue(new Error('Could not reach the server at http://x'));
    await renderDetailFromServer('exam');

    typeIn('week', '7');
    typeHours('12');
    pressSave();

    expect(await screen.findByTestId('task-problem')).toHaveTextContent(
      'Could not save, so nothing has changed. Could not reach the server at http://x'
    );
    expect(screen.getByLabelText('Due: Week 6')).toBeTruthy();
    expect(screen.getByLabelText('Estimated hours: 8 hours')).toBeTruthy();
    expect(screen.getByLabelText('Week 6, 18 hours')).toBeTruthy();
    expect(screen.queryByTestId('task-saved')).toBeNull();
  });

  it('says Saving… and cannot be pressed twice while it saves', async () => {
    let finish: (value: Awaited<ReturnType<typeof updateTask>>) => void = () => {};
    mockUpdateTask.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderDetailFromServer('exam');

    typeHours('12');
    pressSave();

    expect(await screen.findByText('Saving…')).toBeTruthy();
    pressSave();
    expect(mockUpdateTask).toHaveBeenCalledTimes(1);

    finish({ ...midterm, estimatedHours: 12 });
    await waitFor(() => expect(screen.getByTestId('task-saved')).toBeTruthy());
  });

  it('does not call the server when nothing changed', async () => {
    await renderDetailFromServer('exam');
    pressSave();
    expect(await screen.findByTestId('task-saved')).toBeTruthy();
    expect(mockUpdateTask).not.toHaveBeenCalled();
  });

  it('does not call the server for details it refuses', async () => {
    await renderDetailFromServer('exam');
    typeHours('101');
    pressSave();
    expect(screen.getByTestId('task-problem')).toBeTruthy();
    expect(mockUpdateTask).not.toHaveBeenCalled();
  });
});

// #310: a student can add, change and clear an assignment's description.
describe('the description (#310)', () => {
  const midterm = wallSemester.tasks[1];
  /** The sample with the midterm described. */
  const described = (description: string): Semester => ({
    ...wallSemester,
    tasks: wallSemester.tasks.map((t) => (t.id === 'exam' ? { ...t, description } : t)),
  });
  const card = () => screen.getByTestId('task-description');
  const input = () => screen.getByTestId('task-description-input');
  const pressSaveDescription = () => fireEvent.press(screen.getByRole('button', { name: 'Save the description' }));

  it('shows the description, with a button to edit it', () => {
    renderDetail('exam', described('Chapters 1 to 4.'));
    expect(card()).toHaveTextContent(/Chapters 1 to 4\./);
    expect(screen.getByRole('button', { name: 'Edit the description' })).toBeTruthy();
  });

  it('says there is none, with a button to add one', () => {
    renderDetail('exam');
    expect(card()).toHaveTextContent(/No description yet/);
    expect(screen.getByRole('button', { name: 'Add a description' })).toBeTruthy();
    expect(screen.queryByTestId('task-description-input')).toBeNull();
  });

  it('adds one on the server, then shows it', async () => {
    mockUpdateTask.mockResolvedValue({ ...midterm, description: 'Chapters 1 to 4.' });
    await renderDetailFromServer('exam');

    fireEvent.press(screen.getByRole('button', { name: 'Add a description' }));
    fireEvent.changeText(input(), '  Chapters 1 to 4. ');
    pressSaveDescription();

    expect(await screen.findByTestId('task-description-saved')).toHaveTextContent('Saved.');
    expect(mockUpdateTask).toHaveBeenCalledWith('exam', { description: 'Chapters 1 to 4.' });
    expect(card()).toHaveTextContent(/Chapters 1 to 4\./);
    expect(screen.queryByTestId('task-description-input')).toBeNull();
  });

  it('starts the box at the whole description, even a long one', async () => {
    const long = `${'word '.repeat(200)}end`;
    await renderDetailFromServer('exam', described(long));
    fireEvent.press(screen.getByRole('button', { name: 'Edit the description' }));
    expect(input().props.value).toBe(long);
    expect(input().props.multiline).toBe(true);
  });

  it('changes one, keeping its lines', async () => {
    mockUpdateTask.mockResolvedValue({ ...midterm, description: 'Part A.\nPart B.' });
    await renderDetailFromServer('exam', described('Chapters 1 to 4.'));

    fireEvent.press(screen.getByRole('button', { name: 'Edit the description' }));
    fireEvent.changeText(input(), 'Part A.\nPart B.');
    pressSaveDescription();

    await screen.findByTestId('task-description-saved');
    expect(mockUpdateTask).toHaveBeenCalledWith('exam', { description: 'Part A.\nPart B.' });
    expect(card()).toHaveTextContent(/Part A\.\s+Part B\./);
  });

  it('sends null to clear it when the box is emptied', async () => {
    mockUpdateTask.mockResolvedValue(midterm);
    await renderDetailFromServer('exam', described('Chapters 1 to 4.'));

    fireEvent.press(screen.getByRole('button', { name: 'Edit the description' }));
    fireEvent.changeText(input(), '   ');
    pressSaveDescription();

    await screen.findByTestId('task-description-saved');
    expect(mockUpdateTask).toHaveBeenCalledWith('exam', { description: null });
    expect(card()).toHaveTextContent(/No description yet/);
  });

  it('keeps a description added with no server on this device', async () => {
    renderDetail('exam');
    fireEvent.press(screen.getByRole('button', { name: 'Add a description' }));
    fireEvent.changeText(input(), 'Chapters 1 to 4.');
    pressSaveDescription();

    expect(await screen.findByTestId('task-description-saved')).toBeTruthy();
    expect(card()).toHaveTextContent(/Chapters 1 to 4\./);
    expect(mockUpdateTask).not.toHaveBeenCalled();
  });

  it('Cancel puts back what was there and saves nothing', async () => {
    await renderDetailFromServer('exam', described('Chapters 1 to 4.'));
    fireEvent.press(screen.getByRole('button', { name: 'Edit the description' }));
    fireEvent.changeText(input(), 'Something else');
    fireEvent.press(screen.getByRole('button', { name: 'Cancel editing the description' }));

    expect(card()).toHaveTextContent(/Chapters 1 to 4\./);
    expect(screen.queryByTestId('task-description-input')).toBeNull();
    expect(mockUpdateTask).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: 'Edit the description' }));
    expect(input().props.value).toBe('Chapters 1 to 4.');
  });

  it('does not call the server when nothing changed', async () => {
    await renderDetailFromServer('exam', described('Chapters 1 to 4.'));
    fireEvent.press(screen.getByRole('button', { name: 'Edit the description' }));
    fireEvent.changeText(input(), 'Chapters 1 to 4.  ');
    pressSaveDescription();

    expect(screen.queryByTestId('task-description-input')).toBeNull();
    expect(mockUpdateTask).not.toHaveBeenCalled();
  });

  it('refuses more than 10,000 characters without calling the server', async () => {
    await renderDetailFromServer('exam');
    fireEvent.press(screen.getByRole('button', { name: 'Add a description' }));
    fireEvent.changeText(input(), 'a'.repeat(10_001));
    pressSaveDescription();

    expect(screen.getByTestId('task-description-problem')).toHaveTextContent(
      'Keep the description to 10,000 characters or fewer.'
    );
    expect(mockUpdateTask).not.toHaveBeenCalled();
  });

  it('keeps the old description and the typing, and says why, when saving fails', async () => {
    mockUpdateTask.mockRejectedValue(new Error('Could not reach the server at http://x'));
    await renderDetailFromServer('exam', described('Chapters 1 to 4.'));

    fireEvent.press(screen.getByRole('button', { name: 'Edit the description' }));
    fireEvent.changeText(input(), 'Chapters 5 to 8.');
    pressSaveDescription();

    expect(await screen.findByTestId('task-description-problem')).toHaveTextContent(
      'Could not save, so nothing has changed. Could not reach the server at http://x'
    );
    expect(input().props.value).toBe('Chapters 5 to 8.');
    expect(screen.queryByTestId('task-description-saved')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Cancel editing the description' }));
    expect(card()).toHaveTextContent(/Chapters 1 to 4\./);
  });

  it('says Saving… and cannot be pressed twice while it saves', async () => {
    let finish: (value: Awaited<ReturnType<typeof updateTask>>) => void = () => {};
    mockUpdateTask.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderDetailFromServer('exam');

    fireEvent.press(screen.getByRole('button', { name: 'Add a description' }));
    fireEvent.changeText(input(), 'Chapters 1 to 4.');
    pressSaveDescription();

    expect(await screen.findByText('Saving…')).toBeTruthy();
    pressSaveDescription();
    expect(mockUpdateTask).toHaveBeenCalledTimes(1);

    await act(async () => finish({ ...midterm, description: 'Chapters 1 to 4.' }));
    await waitFor(() => expect(screen.getByTestId('task-description-saved')).toBeTruthy());
  });

  it('leaves the description alone when the week or hours are saved', async () => {
    mockUpdateTask.mockResolvedValue({ ...midterm, description: 'Chapters 1 to 4.', estimatedHours: 12 });
    await renderDetailFromServer('exam', described('Chapters 1 to 4.'));
    typeHours('12');
    pressSave();
    await screen.findByTestId('task-saved');
    expect(mockUpdateTask).toHaveBeenCalledWith('exam', { estimatedHours: 12 });
    expect(card()).toHaveTextContent(/Chapters 1 to 4\./);
  });
});

describe('Add estimate on the row saves on the server too', () => {
  async function renderWeekFromServer() {
    mockFetchSemester.mockResolvedValue(wallSemester);
    render(
      <SemesterProvider>
        <WeekScreen />
      </SemesterProvider>
    );
    await screen.findByTestId('row-post');
  }

  const addEstimate = async (text: string) => {
    fireEvent.press(screen.getByTestId('estimate-open-post'));
    fireEvent.changeText(screen.getByTestId('estimate-input-post'), text);
    fireEvent.press(screen.getByTestId('estimate-save-post'));
    await act(async () => {});
  };

  it('sends the first estimate with PATCH /tasks/:id', async () => {
    mockUpdateTask.mockResolvedValue({ ...wallSemester.tasks[3], estimatedHours: 3 });
    await renderWeekFromServer();
    await addEstimate('3');
    expect(mockUpdateTask).toHaveBeenCalledWith('post', { estimatedHours: 3 });
    expect(screen.getByTestId('row-post')).toHaveTextContent(/3 hrs/);
  });

  it('keeps the box open, and says so, when it could not be saved', async () => {
    mockUpdateTask.mockRejectedValue(new Error('Could not reach the server at http://x'));
    await renderWeekFromServer();
    await addEstimate('3');
    expect(screen.getByTestId('estimate-failed-post')).toHaveTextContent('Could not save. Try again.');
    expect(screen.getByTestId('estimate-input-post').props.value).toBe('3');
    expect(screen.queryByText('3 hrs')).toBeNull();
  });
});

// TJ's bug list: the details just said "Hours", which did not say whose hours or of what.
describe('explaining the hours on an assignment', () => {
  it('calls them estimated hours and says what to count', () => {
    renderDetail('exam');
    // Both the figure and the box to change it say "Estimated hours".
    expect(screen.getAllByText('Estimated hours')).toHaveLength(2);
    expect(screen.getByTestId('task-hours-help')).toHaveTextContent(
      /how long you expect it to take you, outside class/
    );
  });
});

