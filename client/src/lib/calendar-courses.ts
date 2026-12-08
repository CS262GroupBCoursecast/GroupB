/** The source identity is separate from the eventual semester course selection. */
type CalendarSource = { eventId: string; moodleCourse: string | null };

export function calendarCourseKey(row: CalendarSource): string {
  const label = row.moodleCourse?.trim().replace(/\s+/g, ' ').toUpperCase();
  // Events without a course may be unrelated; never place them as one group.
  return label ? `course:${label}` : `event:${row.eventId}`;
}

export function groupCalendarRows<T extends CalendarSource>(rows: T[]): { key: string; label: string | null; rows: T[] }[] {
  const groups = new Map<string, { key: string; label: string | null; rows: T[] }>();
  for (const row of rows) {
    const key = calendarCourseKey(row);
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { key, label: row.moodleCourse?.trim() || null, rows: [row] });
  }
  return [...groups.values()];
}

/** A catalog query, not a course to create automatically. Sections/terms stay in the source label. */
export function courseQuery(label: string): string {
  const match = /^([a-z]{1,8})[\s-]*(\d{2,4})(?=$|[\s-])/i.exec(label.trim());
  return match ? `${match[1].toUpperCase()} ${match[2]}` : label.trim();
}
