/**
 * Rules that code checks, shared by the routes. The database checks each row
 * against the same limits (docs/design/DATABASE_DESIGN.md section 5), so a value
 * the API accepts can always be saved.
 */
/** Most hours a week a student can say they have. Same as the client's MAX_WEEKLY_HOURS. */
export const MAX_WEEKLY_CAPACITY = 80;

/** Weeks in a semester when the student has not said (#320). Same as the phone's WEEKS_IN_SEMESTER. */
export const WEEKS_IN_SEMESTER = 15;

/**
 * #320: how long a semester can be. One-week sessions exist, so anything from
 * 1 to 30 weeks is allowed. The database's week checks use the same 30.
 */
export const MIN_SEMESTER_WEEKS = 1;
export const MAX_SEMESTER_WEEKS = 30;

/** True when value is a whole number of weeks a semester can have. */
export function isValidSemesterWeeks(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= MIN_SEMESTER_WEEKS && (value as number) <= MAX_SEMESTER_WEEKS;
}

/** True when value is a whole-number week inside a semester of `weeks` weeks. */
export function isWeekIn(value: unknown, weeks: number): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= weeks;
}

/**
 * The most hours a task estimate or a review can have. Same limit as the
 * client's MAX_ESTIMATE_HOURS and the database's CHECK, so a value the API
 * accepts can always be saved.
 */
export const MAX_HOURS = 100;

/** True when value is a number more than 0 and up to MAX_HOURS. */
export function isValidHours(value: unknown): value is number {
  return typeof value === 'number' && value > 0 && value <= MAX_HOURS;
}

/**
 * The longest description a student can save on an assignment (#310), after
 * trimming. Same as the client's MAX_DESCRIPTION_LENGTH. Long enough for a
 * pasted Moodle description; the database column has no limit of its own.
 */
export const MAX_DESCRIPTION_LENGTH = 10_000;
