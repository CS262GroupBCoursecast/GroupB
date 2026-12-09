import type { TaskChange } from './api';
import { MAX_ESTIMATE_HOURS, parseEstimate } from './estimate';
import { Task, WEEKS_IN_SEMESTER } from './types';

/** What the student typed on an assignment's details (US-44). */
export type TaskEditText = {
  dueWeek: string;
  hours: string;
};

export type CheckedTaskEdit = { ok: true; change: TaskChange } | { ok: false; problem: string };

/** The task as the boxes on its details start: its due week and hours. */
export function editTextFor(task: Task): TaskEditText {
  return {
    dueWeek: String(task.dueWeek),
    hours: task.estimatedHours === null ? '' : String(task.estimatedHours),
  };
}

/**
 * Checks what the student typed, with the same rules as the server
 * (PATCH /tasks/:id): a due week from 1 to 15, and hours more than 0 and
 * up to 100, or blank for "not known yet".
 * The change holds only the fields that differ from the task, so an empty
 * change means there is nothing to save.
 */
export function checkTaskEdit(task: Task, text: TaskEditText, weeks: number = WEEKS_IN_SEMESTER): CheckedTaskEdit {
  const weekText = text.dueWeek.trim();
  const dueWeek = Number(weekText);
  if (!/^\d+$/.test(weekText) || dueWeek < 1 || dueWeek > weeks) {
    return { ok: false, problem: `The due week must be a whole number from 1 to ${weeks}.` };
  }

  const hours = parseEstimate(text.hours);
  if (!hours.ok) {
    return { ok: false, problem: `Enter hours more than 0 and up to ${MAX_ESTIMATE_HOURS}, or leave them blank.` };
  }

  const change: TaskChange = {};
  if (dueWeek !== task.dueWeek) change.dueWeek = dueWeek;
  if (hours.hours !== task.estimatedHours) change.estimatedHours = hours.hours;
  return { ok: true, change };
}

/**
 * The longest description a student can save (#310), after trimming. Same as
 * the server's MAX_DESCRIPTION_LENGTH, which refuses anything longer.
 */
export const MAX_DESCRIPTION_LENGTH = 10_000;

export type CheckedDescription = { ok: true; change: TaskChange } | { ok: false; problem: string };

/**
 * Checks a description the student typed (#310). It is trimmed, and blank
 * text clears it (null). The change is empty when the description is the
 * same as before, so there is nothing to save.
 */
export function checkDescriptionEdit(task: Task, text: string): CheckedDescription {
  const trimmed = text.trim();
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    return { ok: false, problem: `Keep the description to ${MAX_DESCRIPTION_LENGTH.toLocaleString('en-US')} characters or fewer.` };
  }
  const description = trimmed === '' ? null : trimmed;
  return { ok: true, change: description === (task.description ?? null) ? {} : { description } };
}
