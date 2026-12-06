import { useEffect, useRef } from 'react';
import { clearStartReminders, syncStartReminders } from '../lib/notifications';
import { Semester } from '../lib/types';
import { useSemester } from '../state/semester-store';

/** Only what the reminders read, so an unrelated change does not reschedule them. */
function reminderKey(semester: Semester): string {
  return JSON.stringify([
    semester.semesterStartDate ?? null,
    semester.currentWeek,
    semester.weeklyCapacity,
    semester.weekHours ?? [],
    semester.courses.map((c) => [c.id, c.code]),
    semester.tasks.map((t) => [t.id, t.title, t.courseId, t.dueWeek, t.estimatedHours, t.spreadWeeks ?? 1, t.done]),
  ]);
}

/**
 * #250: keeps the phone's start reminders in step with the semester. It draws
 * nothing. Whenever the work, the hours or the start date change, the
 * reminders are scheduled again; when it goes away (logging out), they are
 * cleared, so the next student on the phone does not get them.
 *
 * Syncs run one after another, so a quick run of edits cannot leave an older
 * list scheduled. A failure only means no reminders; the app carries on.
 */
export function StartReminders() {
  const { semester } = useSemester();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const synced = useRef<string | null>(null);

  useEffect(() => {
    const key = reminderKey(semester);
    if (key === synced.current) return; // something the reminders do not read changed
    synced.current = key;
    queue.current = queue.current.then(() => syncStartReminders(semester)).catch(() => {});
  }, [semester]);

  useEffect(
    () => () => {
      queue.current = queue.current.then(() => clearStartReminders()).catch(() => {});
    },
    []
  );

  return null;
}
