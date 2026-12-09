/**
 * #259: working out which semester week it is from the day the semester began.
 *
 * The same rules as the server's weeks.ts: weeks run Monday to Sunday, so week
 * 1 is the Monday of the week the student chose as their start date, and the
 * week is clamped to 1 to 15. Everything is UTC so a date gives the same week
 * on the phone and on the server.
 */
import { WEEKS_IN_SEMESTER } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The Monday (00:00 UTC) of the week a moment falls in. */
export function mondayOf(moment: Date): Date {
  const day = new Date(Date.UTC(moment.getUTCFullYear(), moment.getUTCMonth(), moment.getUTCDate()));
  const sinceMonday = (day.getUTCDay() + 6) % 7; // Sunday is 0 in JavaScript
  return new Date(day.getTime() - sinceMonday * DAY_MS);
}

/**
 * A YYYY-MM-DD date as 00:00 UTC that day, or null when it is not one.
 * Date.UTC rolls month 13 into next year and day 31 into the next month, so a
 * date that does not come back the same was never a real date.
 */
export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  const real =
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(mo) - 1 &&
    date.getUTCDate() === Number(d);
  return real ? date : null;
}

/** True when value is a real YYYY-MM-DD date. */
export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && parseIsoDate(value) !== null;
}

/** A date as YYYY-MM-DD in UTC, for sending to the server. */
export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The Monday week 1 began for a start date, or null when the date is not real. */
export function semesterStartFromDate(startDate: string): Date | null {
  const date = parseIsoDate(startDate);
  return date === null ? null : mondayOf(date);
}

/**
 * Which week today falls in, counted from the start date's Monday, clamped to
 * the semester's weeks (15 unless the student set another length, #320).
 * Null when the start date is not a real date.
 */
export function currentWeekFrom(startDate: string, today: Date, weeks: number = WEEKS_IN_SEMESTER): number | null {
  const start = semesterStartFromDate(startDate);
  if (start === null) return null;
  const week = Math.floor((today.getTime() - start.getTime()) / (7 * DAY_MS)) + 1;
  return Math.min(Math.max(week, 1), weeks);
}
