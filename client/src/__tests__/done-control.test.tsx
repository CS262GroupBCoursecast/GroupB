import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import WeekScreen from '../app/(tabs)/week';
import TaskDetailScreen from '../app/task/[id]';
import { TaskRow } from '../components/TaskRow';
import { Semester } from '../lib/types';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

let mockId = 'exam';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: mockId }),
  useRouter: () => ({ push: jest.fn() }),
}));

const reply = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => JSON.parse(JSON.stringify(body)) }) as Response;
const originalFetch = globalThis.fetch;
const fetchMock = jest.fn();
let stored: Semester;
const exam = () => stored.tasks.find((t) => t.id === 'exam')!;
const patches = () => fetchMock.mock.calls.filter(([, options]) => options?.method === 'PATCH');
const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };

beforeEach(() => {
  mockId = 'exam';
  stored = JSON.parse(JSON.stringify(wallSemester));
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
    if (url.endsWith('/semester')) return reply(stored);
    if (url.endsWith('/tasks/exam') && options?.method === 'PATCH') {
      Object.assign(exam(), JSON.parse(options.body as string));
      return reply({ ...exam() });
    }
    if (url.endsWith('/courses/c2/reviews')) return reply({ id: 'review-1', courseId: 'c2', title: 'Midterm', hours: 3, comment: '' });
    throw new Error(`Unexpected test request: ${url}`);
  });
  globalThis.fetch = fetchMock as typeof fetch;
});
afterEach(() => { globalThis.fetch = originalFetch; });

function ToggleProbe() {
  const { semester, toggleDone } = useSemester();
  const [error, setError] = useState('');
  return <>
    <Text testID="done-state">{String(semester.tasks.find((t) => t.id === 'exam')!.done)}</Text>
    <Pressable testID="toggle-exam" onPress={() => { void toggleDone('exam')?.catch((e: Error) => setError(e.message)); }}><Text>Toggle</Text></Pressable>
    <Text testID="done-error">{error}</Text>
  </>;
}

describe('done is persisted before changing the semester', () => {
  it('PATCHes true, survives reload, and PATCHes false for Undo', async () => {
    const view = render(<SemesterProvider><ToggleProbe /></SemesterProvider>);
    await screen.findByTestId('done-state');
    await press('toggle-exam');
    expect(patches()).toHaveLength(1);
    expect(JSON.parse(patches()[0][1].body)).toEqual({ done: true });
    expect(screen.getByTestId('done-state')).toHaveTextContent('true');
    view.unmount();
    render(<SemesterProvider><ToggleProbe /></SemesterProvider>);
    expect(await screen.findByTestId('done-state')).toHaveTextContent('true');
    await press('toggle-exam');
    expect(JSON.parse(patches()[1][1].body)).toEqual({ done: false });
    expect(screen.getByTestId('done-state')).toHaveTextContent('false');
  });

  it('waits for the server and coalesces a repeated tap on the same task', async () => {
    let finish: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => { finish = resolve; });
    fetchMock.mockImplementation(async (url: string) => url.endsWith('/semester') ? reply(stored) : pending);
    render(<SemesterProvider><ToggleProbe /></SemesterProvider>);
    await screen.findByTestId('done-state');
    await press('toggle-exam');
    await press('toggle-exam');
    expect(patches()).toHaveLength(1);
    expect(screen.getByTestId('done-state')).toHaveTextContent('false');
    await act(async () => finish(reply({ ...exam(), done: true })));
    expect(screen.getByTestId('done-state')).toHaveTextContent('true');
  });

  it('keeps the task unchanged on failure and returns the error to its caller', async () => {
    fetchMock.mockImplementation(async (url: string) => url.endsWith('/semester') ? reply(stored) : reply({ error: 'Save failed' }, 503));
    render(<SemesterProvider><ToggleProbe /></SemesterProvider>);
    await screen.findByTestId('done-state');
    await press('toggle-exam');
    expect(patches()).toHaveLength(1);
    expect(screen.getByTestId('done-state')).toHaveTextContent('false');
    expect(screen.getByTestId('done-error')).toHaveTextContent('Save failed');
  });

  it('uses the done value the server kept', async () => {
    fetchMock.mockImplementation(async (url: string) => url.endsWith('/semester') ? reply(stored) : reply(exam()));
    render(<SemesterProvider><ToggleProbe /></SemesterProvider>);
    await screen.findByTestId('done-state');
    await press('toggle-exam');
    expect(patches()).toHaveLength(1);
    expect(screen.getByTestId('done-state')).toHaveTextContent('false');
  });
});

describe('the labelled row pill', () => {
  it('shows Done, preserves checkbox semantics, and calls Done/Undo', () => {
    const onDone = jest.fn(), onUndo = jest.fn();
    const props = { task: exam(), courseCode: 'MATH 251', overdueSince: null, startNow: false, onDone, onUndo, onEstimate: jest.fn() };
    const view = render(<TaskRow {...props} />);
    const pill = screen.getByTestId('done-exam');
    expect(within(pill).getByText('Done')).toBeTruthy();
    expect(pill).toHaveAccessibleName('Mark Midterm done');
    expect(pill).not.toBeChecked();
    fireEvent.press(pill);
    expect(onDone).toHaveBeenCalledTimes(1);
    view.rerender(<TaskRow {...props} markedDone />);
    expect(screen.getByTestId('done-exam')).toBeChecked();
    expect(within(screen.getByTestId('done-exam')).getByText('Done')).toBeTruthy();
    fireEvent.press(screen.getByTestId('done-exam'));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Marked done')).toBeTruthy();
  });
});

// Usability test 2: This week's rows showed blank gray tiles for assignments
// with no stored kind, while the details guessed one from the title.
describe('the kind tile on a row', () => {
  const props = { courseCode: 'THTR 203', overdueSince: null, startNow: false, onDone: jest.fn(), onUndo: jest.fn(), onEstimate: jest.fn() };

  it('guesses the kind from the title when the assignment has none', () => {
    render(<TaskRow {...props} task={{ ...exam(), category: undefined, title: 'Reading 1 due' }} />);
    expect(screen.getByLabelText('Reading')).toBeTruthy();
    expect(screen.queryByLabelText('No category')).toBeNull();
  });

  it('keeps the kind the assignment already has', () => {
    render(<TaskRow {...props} task={{ ...exam(), category: 'project', title: 'Reading 1 due' }} />);
    expect(screen.getByLabelText('Project')).toBeTruthy();
  });

  it('stays blank when the title gives no clue', () => {
    render(<TaskRow {...props} task={{ ...exam(), category: undefined, title: 'Sprint 1 demo' }} />);
    expect(screen.getByLabelText('No category')).toBeTruthy();
  });
});

describe('assignment details', () => {
  it('marks an overdue task done and not done on device, updates Status, and closes the hours question on Skip', async () => {
    render(<SemesterProvider initial={{ ...wallSemester, currentWeek: 7 }}><TaskDetailScreen /></SemesterProvider>);
    expect(screen.getByLabelText('Due: Week 6 · overdue')).toBeTruthy();
    await press('task-toggle-done');
    expect(screen.getByLabelText('Status: Done')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark as not done' })).toBeTruthy();
    expect(screen.getByTestId('hours-review')).toBeTruthy();
    await press('hours-review-close');
    expect(screen.queryByTestId('hours-review')).toBeNull();
    await press('task-toggle-done');
    expect(screen.getByLabelText('Status: To do')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark as done' })).toBeTruthy();
    expect(screen.queryByTestId('hours-review')).toBeNull();
  });

  it('saves done through the server and closes the inline hours question after Save', async () => {
    render(<SemesterProvider><TaskDetailScreen /></SemesterProvider>);
    await screen.findByTestId('task-title');
    await press('task-toggle-done');
    expect(JSON.parse(patches()[0][1].body)).toEqual({ done: true });
    expect(screen.getByLabelText('Status: Done')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('hours-review-input'), '3');
    await press('hours-review-save');
    expect(screen.queryByTestId('hours-review')).toBeNull();
    expect(screen.getByLabelText('Status: Done')).toBeTruthy();
  });

  it('keeps Status and hours review unchanged after a failed done save', async () => {
    fetchMock.mockImplementation(async (url: string) => url.endsWith('/semester') ? reply(stored) : reply({ error: 'Save failed' }, 503));
    render(<SemesterProvider><TaskDetailScreen /></SemesterProvider>);
    await screen.findByTestId('task-title');
    await press('task-toggle-done');
    expect(screen.getByLabelText('Status: To do')).toBeTruthy();
    expect(screen.queryByTestId('hours-review')).toBeNull();
    expect(screen.getByText(/Could not save, so nothing has changed.*Save failed/)).toBeTruthy();
  });

  it('keeps a row in place with an error when its done save fails', async () => {
    stored.currentWeek = 5;
    fetchMock.mockImplementation(async (url: string) => url.endsWith('/semester') ? reply(stored) : reply({ error: 'Save failed' }, 503));
    render(<SemesterProvider><WeekScreen /></SemesterProvider>);
    await screen.findByTestId('done-exam');
    await press('done-exam');
    expect(screen.getByTestId('done-exam')).not.toBeChecked();
    expect(screen.queryByTestId('hours-review')).toBeNull();
    await waitFor(() => expect(screen.getByText(/Could not save, so nothing has changed.*Save failed/)).toBeTruthy());
  });
});
