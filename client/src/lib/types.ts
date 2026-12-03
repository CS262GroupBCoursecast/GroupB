import { Category } from './categories';

/**
 * The whole data model. If a field is not used by a function in lib/
 * or drawn on a screen in app/, it does not belong here yet.
 */

export type Task = {
  id: string;
  courseId: string;
  title: string;
  /**
   * What the assignment is about (#248). Undefined for the many syllabus
   * assignments with no description; filled from a matched Moodle event.
   */
  description?: string;
  /**
   * What kind of work this is. Undefined means it could not be classified,
   * which is not a failure: the task shows a neutral tile and sorts normally.
   */
  category?: Category;
  /** Week of the semester the task is due, 1-15. */
  dueWeek: number;
  /** How long we think it takes. null means nobody has estimated it. */
  estimatedHours: number | null;
  /**
   * How many weeks the work is spread across, ending at dueWeek.
   * A 12-hour project with spreadWeeks: 3 puts 4 hours in each of
   * the three weeks up to and including its due week. Defaults to 1.
   */
  spreadWeeks?: number;
  done: boolean;
};

export type Course = {
  id: string;
  code: string;
  name: string;
  /** null when the syllabus has no attendance policy. */
  attendance: { allowed: number; used: number } | null;
};

export type Semester = {
  label: string;
  /** Which week we are in right now, 1-15. */
  currentWeek: number;
  /**
   * The day the student's semester began, as YYYY-MM-DD (#259), or null when
   * they have not said. With a date, currentWeek is worked out from it.
   */
  semesterStartDate?: string | null;
  /** Hours per week the student says they have for school. */
  weeklyCapacity: number;
  /**
   * Weeks the student gave their own hours (#148), replacing weeklyCapacity
   * in those weeks. A week that is not listed uses weeklyCapacity.
   */
  weekHours?: WeekHours[];
  courses: Course[];
  tasks: Task[];
};

/** A student's hours for one week, replacing their weekly number that week (#148). */
export type WeekHours = {
  week: number;
  hours: number;
};

/** Projected hours of remaining work in one week. */
export type WeekLoad = {
  week: number;
  hours: number;
};

/** A run of consecutive weeks that are over capacity. */
export type CrunchWindow = {
  startWeek: number;
  endWeek: number;
  peakHours: number;
};

/** Weeks in a semester. Fixed for now; real dates arrive in phase 2. */
export const WEEKS_IN_SEMESTER = 15;
