/**
 * #354: the words for the hours a student sets aside, in one place so every
 * screen uses the same ones and the two numbers are never mixed up.
 *
 * - "hours a week" is the dashed line on Forecast, the same for every week
 *   (Settings, the welcome step, the chart).
 * - "hours for week N" is one week's own hours, which replace the dashed line
 *   in that week only.
 *
 * An assignment's own number stays "Estimated hours". In usability test 2 a
 * participant asked to change week 5 changed an assignment's hours instead,
 * so the two buttons below must never be worded the same.
 */
export const HOURS_WORDS = {
  weekly: {
    /** The Settings row. */
    title: 'Hours a week',
    /** Under the Settings row. */
    where: 'The dashed line on Forecast',
    /** The welcome step's question. */
    question: 'How many hours a week do you set aside?',
    /** Under the week strip on Forecast. */
    line: (hours: number) => `Dashed line: ${hours} hours a week, for every week`,
    change: 'Change hours a week',
    changeLabel: (hours: number) => `Change hours a week, now ${hours}, for every week`,
    /** The editor's heading, and what a screen reader calls the box. */
    editor: 'Hours a week, for every week',
    notSaved: (hours: number) => `Could not save. Your hours a week are still ${hours}.`,
  },
  week: {
    /** In the week's detail on Forecast. */
    line: (week: number, hours: number, ownHours: boolean) =>
      `Week ${week}: ${hours} hours set aside${ownHours ? ', for this week only' : ''}`,
    change: (week: number) => `Change hours for week ${week}`,
    changeLabel: (week: number, hours: number) => `Change hours for week ${week} only, now ${hours}`,
    /** Clears the week's own hours. */
    useWeekly: (weekly: number) => `Go back to ${weekly} hours a week`,
    useWeeklyLabel: (week: number, weekly: number) => `Week ${week} goes back to your ${weekly} hours a week`,
    /** The editor's heading, and what a screen reader calls the box. */
    editor: (week: number) => `Hours for week ${week} only`,
    othersStay: (weekly: number) => `Your other weeks stay at ${weekly} hours a week.`,
    saved: (week: number, hours: number, weekly: number) =>
      `Saved. Week ${week} now has ${hours} hours; your other weeks stay at ${weekly} hours a week.`,
    savedWeekly: (week: number, weekly: number) => `Saved. Week ${week} is back to your ${weekly} hours a week.`,
    notSaved: (week: number, hours: number) => `Could not save. Week ${week} still has ${hours} hours.`,
  },
} as const;
