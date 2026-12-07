import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { planStartReminders } from './reminders';
import { Semester } from './types';

/**
 * #250: the phone's own scheduled reminders, for the week a big assignment
 * should start. What to schedule is worked out in lib/reminders.ts; this file
 * only talks to expo-notifications. Nothing here runs on the web, where the
 * app is only previewed.
 *
 * Every sync cancels the app's scheduled reminders and schedules them all
 * again from the current work. That is simpler than keeping each one in step
 * with every edit, and the list is short (at most 64).
 */

/** The Android channel the reminders arrive on, which students can turn off in Settings. */
export const REMINDER_CHANNEL = 'start-reminders';

/**
 * Schedules the reminders for this semester, replacing any scheduled before,
 * and returns how many were scheduled. Permission is asked for only once
 * there is something to remind about, and never again after a no.
 */
export async function syncStartReminders(semester: Semester, now: Date = new Date()): Promise<number> {
  if (Platform.OS === 'web') return 0;
  const planned = planStartReminders(semester, now);

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && planned.length > 0 && permission.status === 'undetermined' && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return 0;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: 'Start reminders',
      importance: AndroidImportance.DEFAULT,
    });
  }

  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const reminder of planned) {
    await Notifications.scheduleNotificationAsync({
      content: { title: reminder.title, body: reminder.body, data: { taskId: reminder.taskId } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminder.date,
        channelId: REMINDER_CHANNEL,
      },
    });
  }
  return planned.length;
}

/**
 * Shows a reminder that arrives while the app is open, as a banner. Without a
 * handler, expo-notifications does not show it then. Called once, at start-up.
 */
export function showRemindersWhileOpen(): void {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/** Cancels every scheduled reminder, for when the student logs out. */
export async function clearStartReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
