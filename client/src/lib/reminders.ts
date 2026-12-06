import { capacityByWeek } from './capacity';
import { earlierStart } from './tasks';
import { Semester } from './types';

/**
 * #250: reminders in the week a big assignment should start.
 *
 * The phone schedules these itself (lib/notifications.ts), so they work with
 * the app closed and need no server. This file only works out what to
 * schedule, so it can be tested without a phone. Dates are in the phone's
 * local time: a reminder at 9 am means 9 am where the student is.
 */

/** iOS keeps at most 64 scheduled notifications per app; Android allows more. */
export const MAX_SCHEDULED = 64;

/** When on the start week's Monday the reminder arrives. */
const REMINDER_HOUR = 9;

export type StartReminder = {
  taskId: string;
  date: Date;
  title: string;
  body: string;
};

/** Midnight, local time, on the Monday of the week `day` falls in. */
function mondayOf(day: Date): Date {
  const monday = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7)); // Sunday is 0
  return monday;
}

/**
 * The Monday week 1 began: the Monday of the student's start date (#259), or,
 * when they gave none, counted back from the week it is now.
 */
export function weekOneMonday(semester: Pick<Semester, 'semesterStartDate' | 'currentWeek'>, today: Date): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(semester.semesterStartDate ?? '');
  if (match) return mondayOf(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const monday = mondayOf(today);
  monday.setDate(monday.getDate() - (semester.currentWeek - 1) * 7);
  return monday;
}

/**
 * One reminder per unfinished assignment that should start before the week
 * it is due (earlierStart, #245, with each week's own hours like the
 * Forecast). Each arrives at 9 am on the Monday of its start week. Start
 * weeks whose Monday morning has passed are left out. Soonest first, at most
 * MAX_SCHEDULED.
 */
export function planStartReminders(semester: Semester, now: Date): StartReminder[] {
  const capacityOf = capacityByWeek(semester);
  const weekOne = weekOneMonday(semester, now);
  const code = (courseId: string) => semester.courses.find((c) => c.id === courseId)?.code;

  const reminders: StartReminder[] = [];
  for (const task of semester.tasks) {
    const start = earlierStart(task, capacityOf(task.dueWeek));
    if (start === null || task.estimatedHours === null) continue;
    const date = new Date(weekOne);
    date.setDate(date.getDate() + (start - 1) * 7); // setDate keeps 9 am across a clock change
    date.setHours(REMINDER_HOUR, 0, 0, 0);
    if (date.getTime() <= now.getTime()) continue;

    const hours = Math.max(1, Math.round(task.estimatedHours));
    const course = code(task.courseId);
    reminders.push({
      taskId: task.id,
      date,
      title: `Start ${task.title} this week`,
      body: `${course ? `${course} · ` : ''}about ${hours} ${hours === 1 ? 'hour' : 'hours'}, due in week ${task.dueWeek}`,
    });
  }

  return reminders
    .sort((a, b) => a.date.getTime() - b.date.getTime() || a.title.localeCompare(b.title))
    .slice(0, MAX_SCHEDULED);
}
