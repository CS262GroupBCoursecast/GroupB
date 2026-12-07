import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { Platform, Pressable, Text } from 'react-native';
import { StartReminders } from '../components/StartReminders';
import { REMINDER_CHANNEL, syncStartReminders } from '../lib/notifications';
import { Semester, Task } from '../lib/types';
import { SemesterProvider, useSemester } from '../state/semester-store';

/**
 * #250: the phone schedules a reminder for the Monday a big assignment should
 * start (see lib/reminders.test.ts for which ones and when). Here: asking
 * for permission only once there is something to remind about, scheduling
 * them all again whenever the work changes, nothing on the web, and nothing
 * left behind after logging out.
 */

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { DEFAULT: 3 },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
}));
const mocked = jest.mocked(Notifications);

const granted = { status: 'granted', granted: true, canAskAgain: true, expires: 'never' };
const undetermined = { status: 'undetermined', granted: false, canAskAgain: true, expires: 'never' };
const denied = { status: 'denied', granted: false, canAskAgain: false, expires: 'never' };

/** Today is in week 3: the semester began two Mondays before this week's. */
function startDate(): string {
  const monday = new Date();
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 14);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`;
}

const bigProject: Task = {
  id: 'proj',
  courseId: 'c1',
  title: 'Big project',
  dueWeek: 10,
  estimatedHours: 12,
  spreadWeeks: 3, // starts in week 8
  done: false,
};

const semester = (tasks: Task[] = [bigProject]): Semester => ({
  label: 'Fall',
  currentWeek: 3,
  semesterStartDate: startDate(),
  weeklyCapacity: 30,
  courses: [{ id: 'c1', code: 'CS 262', name: 'Software Engineering', attendance: null }],
  tasks,
});

/** A button that marks the big project done, as the Done control would. */
function FinishProject() {
  const { replaceTasks } = useSemester();
  return (
    <Pressable onPress={() => replaceTasks([{ ...bigProject, done: true }])}>
      <Text>Finish</Text>
    </Pressable>
  );
}

async function renderReminders(initial: Semester = semester()) {
  const view = render(
    <SemesterProvider initial={initial}>
      <StartReminders />
      <FinishProject />
    </SemesterProvider>
  );
  await act(async () => {});
  return view;
}

const originalOS = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  mocked.getPermissionsAsync.mockResolvedValue(granted as never);
  mocked.requestPermissionsAsync.mockResolvedValue(granted as never);
});
afterEach(() => {
  Platform.OS = originalOS;
});

describe('start reminders (#250)', () => {
  it('schedules a reminder for the week a big assignment should start', async () => {
    await renderReminders();
    expect(mocked.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    const request = mocked.scheduleNotificationAsync.mock.calls[0][0];
    expect(request.content).toEqual({
      title: 'Start Big project this week',
      body: 'CS 262 · about 12 hours, due in week 10',
      data: { taskId: 'proj' },
    });
    const trigger = request.trigger as { type: string; date: Date; channelId: string };
    expect(trigger.type).toBe('date');
    expect(trigger.channelId).toBe(REMINDER_CHANNEL);
    expect(trigger.date.getDay()).toBe(1); // a Monday
    expect(trigger.date.getHours()).toBe(9);
  });

  it('asks for permission once there is something to remind about', async () => {
    mocked.getPermissionsAsync.mockResolvedValue(undetermined as never);
    await renderReminders();
    expect(mocked.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('does not ask when there is nothing to remind about', async () => {
    mocked.getPermissionsAsync.mockResolvedValue(undetermined as never);
    await renderReminders(semester([]));
    expect(mocked.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('schedules nothing, and does not ask again, when the student said no', async () => {
    mocked.getPermissionsAsync.mockResolvedValue(denied as never);
    await renderReminders();
    expect(mocked.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('schedules them all again when the work changes, so a finished assignment is not reminded', async () => {
    await renderReminders();
    jest.clearAllMocks();
    mocked.getPermissionsAsync.mockResolvedValue(granted as never);
    fireEvent.press(screen.getByText('Finish'));
    await act(async () => {});
    expect(mocked.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('clears the reminders after logging out', async () => {
    const view = await renderReminders();
    jest.clearAllMocks();
    view.unmount();
    await act(async () => {});
    expect(mocked.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  });

  it('does nothing on the web, where the app is only previewed', async () => {
    Platform.OS = 'web';
    await expect(syncStartReminders(semester())).resolves.toBe(0);
    expect(mocked.getPermissionsAsync).not.toHaveBeenCalled();
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('sets up a reminders channel on Android', async () => {
    Platform.OS = 'android';
    await syncStartReminders(semester());
    expect(mocked.setNotificationChannelAsync).toHaveBeenCalledWith(
      REMINDER_CHANNEL,
      expect.objectContaining({ name: 'Start reminders' })
    );
  });
});
