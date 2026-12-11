import type { AiAssignment } from './api';
import { parseEstimate } from './estimate';
import { ScannedTask } from './inputs';
import { Course, Task, WEEKS_IN_SEMESTER } from './types';

/**
 * US-30: an assignment found in a syllabus, while the student is reviewing it.
 * Every field is the text in its box, so a half-typed value is never lost.
 */
export type Draft = { title: string; week: string; hours: string };

/** What a reviewed assignment looks like once every field is valid. */
export type Reviewed = { title: string; dueWeek: number; estimatedHours: number | null };

export type CheckedDraft = { ok: true; value: Reviewed } | { ok: false; error: string };

/** The boxes start filled in with what the scanner found. */
export function toDraft(task: ScannedTask): Draft {
  return {
    title: task.title,
    week: String(task.dueWeek),
    hours: task.estimatedHours === null ? '' : String(task.estimatedHours),
  };
}

/**
 * The boxes for an assignment the AI read. A week or hours the AI could not
 * find start empty, never guessed. A blank week is a problem the student has
 * to fill in (checkDraft refuses it), and blank hours are allowed.
 */
export function fromReading(assignment: AiAssignment): Draft {
  return {
    title: assignment.title,
    week: assignment.dueWeek === null ? '' : String(assignment.dueWeek),
    hours: assignment.estimatedHours === null ? '' : String(assignment.estimatedHours),
  };
}

/** Checks one reviewed assignment. The first problem found is the message. */
export function checkDraft(draft: Draft, weeks: number = WEEKS_IN_SEMESTER): CheckedDraft {
  const title = draft.title.trim();
  if (title === '') {
    return { ok: false, error: 'Give the assignment a title.' };
  }

  const week = draft.week.trim();
  const dueWeek = Number(week);
  if (!/^\d+$/.test(week) || dueWeek < 1 || dueWeek > weeks) {
    return { ok: false, error: `The week must be a whole number from 1 to ${weeks}.` };
  }

  const hours = parseEstimate(draft.hours);
  if (!hours.ok) {
    return { ok: false, error: 'Hours must be more than 0 and up to 100, or left blank.' };
  }

  return { ok: true, value: { title, dueWeek, estimatedHours: hours.hours } };
}

/** Warn only when the text clearly names one other course and not this one. */
export function courseMentioned(
  text: string,
  courses: Pick<Course, 'id' | 'code'>[],
  chosenId: string
): string | null {
  const mentioned = courses.filter((course) => {
    const parts = course.code.trim().split(/[\s-]+|(?<=[A-Za-z])(?=\d)/);
    const code = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]*');
    return code !== '' && new RegExp(`(^|[^A-Za-z0-9])${code}(?![A-Za-z0-9])`, 'i').test(text);
  });
  if (mentioned.some((course) => course.id === chosenId)) return null;
  return mentioned.length === 1 ? mentioned[0].code : null;
}

/** Course codes as they are written in a syllabus: "CS 262", "CS-262", "CS262", "MATH 251". */
const WRITTEN_CODE = /(?:^|[^A-Za-z0-9])([A-Z]{2,5})[\s-]?(\d{3})(?![A-Za-z0-9])/g;

const sameCode = (a: string, b: string) => a.replace(/[\s-]+/g, '').toUpperCase() === b.replace(/[\s-]+/g, '').toUpperCase();

/**
 * #318: the course a syllabus is for, when it is not the chosen one, so the
 * student is asked before anything is added (usability test 2: a CS 262
 * syllabus went into CS 336 with no warning, because the student had no
 * CS 262 yet). One of the student's own courses is found first, as
 * `courseMentioned` does; otherwise the code written most often, if the
 * chosen course's code is not written at all. A syllabus that names its
 * own course and a prerequisite asks nothing. `courseId` is the student's
 * course with that code, or null when they have none.
 */
export function namedCourse(
  text: string,
  courses: Pick<Course, 'id' | 'code'>[],
  chosenId: string
): { code: string; courseId: string | null } | null {
  const mine = courseMentioned(text, courses, chosenId);
  if (mine !== null) return { code: mine, courseId: courses.find((course) => course.code === mine)?.id ?? null };
  const chosen = courses.find((course) => course.id === chosenId);
  if (!chosen) return null;
  // A code scores once per mention, and once more for being in the opening
  // lines, where the course is named. Rooms ("Room NH 253") are not courses.
  const scores = new Map<string, number>();
  for (const match of text.matchAll(WRITTEN_CODE)) {
    const code = `${match[1]} ${match[2]}`;
    if (sameCode(code, chosen.code)) return null;
    if (/(room|office|hall|building|bldg)\.?\s*:?\s*$/i.test(text.slice(Math.max(0, match.index - 16), match.index + 1))) continue;
    const head = match.index < 300 && !scores.has(code) ? 1 : 0;
    scores.set(code, (scores.get(code) ?? 0) + 1 + head);
  }
  let best: string | null = null;
  for (const [code, score] of scores) if (best === null || score > (scores.get(best) ?? 0)) best = code;
  if (best === null || (scores.get(best) ?? 0) < 2) return null;
  const own = courses.find((course) => sameCode(course.code, best));
  return { code: own?.code ?? best, courseId: own?.id ?? null };
}

/** A review hint only: adding a matching draft is still the student's choice. */
export function isDuplicate(
  draft: Draft,
  tasks: Pick<Task, 'courseId' | 'title' | 'dueWeek'>[],
  courseId: string
): boolean {
  const week = draft.week.trim();
  if (!/^\d+$/.test(week)) return false;
  return tasks.some((task) =>
    task.courseId === courseId && task.dueWeek === Number(week) &&
    task.title.trim().toLowerCase() === draft.title.trim().toLowerCase()
  );
}
