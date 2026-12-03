/**
 * US-49 (#165): reading the events out of a Moodle calendar export.
 *
 * An iCalendar file (RFC 5545) is lines of NAME;PARAMS:VALUE between
 * BEGIN:VEVENT and END:VEVENT. Moodle's export is simple, so this reads only
 * what the app needs: each event's id (UID), title (SUMMARY), date (DTSTART)
 * and course (CATEGORIES). Written here rather than added as a dependency,
 * because those four fields are all it needs.
 */

export type CalendarEvent = {
  /** Moodle's id for the event, stable across exports. */
  uid: string;
  title: string;
  /** When it is due, as a moment in time. */
  start: Date;
  /**
   * The time zone Moodle wrote on a timed DTSTART (#253), such as
   * "America/Detroit". Undefined for UTC and date-only values.
   */
  timeZone?: string;
  /** Moodle puts the course's short name here, e.g. "CS262-A FA26". */
  categories: string[];
  /**
   * What the event is about, from its DESCRIPTION (#248 option c). Moodle
   * leaves it empty for many events (attendance, quiz closes), so it is
   * undefined then. Shown verbatim: the model never rewrites it.
   */
  description?: string;
};

/** Long lines are folded: a line that starts with a space or tab continues the one before. */
function unfold(text: string): string[] {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

/** Undoes iCalendar's text escapes: \n, \, \; and \\. */
function unescape(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_m, c: string) => (c === 'n' || c === 'N' ? ' ' : c)).trim();
}

/**
 * A wall-clock time in an IANA time zone as a moment in UTC (#253). Two passes
 * cover the hour either side of a daylight-saving change. Null when the zone
 * is not one this runtime knows, so the caller can fall back to UTC.
 */
function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string
): Date | null {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const offsetAt = (ms: number): number | null => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).formatToParts(new Date(ms));
      const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
      const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
      return asUtc - ms;
    } catch {
      return null;
    }
  };
  const first = offsetAt(guess);
  if (first === null) return null;
  const corrected = guess - first;
  const secondOffset = offsetAt(corrected);
  return new Date(secondOffset === null ? corrected : guess - secondOffset);
}

/**
 * A DTSTART value as a moment: 20261116T235900Z (UTC), 20261116T235900 (no
 * zone, read as UTC), or 20261116 (a whole day). A timed value with a TZID is
 * read in that zone (#253). Null when it is not a date.
 */
export function parseIcsDate(value: string, timeZone?: string): Date | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h = '0', mi = '0', s = '0', z] = match;
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)));
  // Date.UTC rolls month 13 into next year and day 31 into the next month, so
  // a date that does not come back the same was never a real date.
  const real =
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(mo) - 1 &&
    date.getUTCDate() === Number(d) &&
    date.getUTCHours() === Number(h) &&
    date.getUTCMinutes() === Number(mi);
  if (!real) return null;
  // A date-only value is a whole day, not a moment: keep it at UTC midnight.
  const timed = /T/.test(value);
  if (timed && z !== 'Z' && timeZone !== undefined) {
    return zonedWallTimeToUtc(Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(s), timeZone);
  }
  return date;
}

/**
 * The calendar day a moment falls on in its own time zone, as UTC midnight of
 * that day (#253). A 23:59 deadline in Detroit stays on its Detroit day, so it
 * does not slip into the next UTC day and the next semester week.
 */
export function localCalendarDate(moment: Date, timeZone?: string): Date {
  const utcDay = new Date(Date.UTC(moment.getUTCFullYear(), moment.getUTCMonth(), moment.getUTCDate()));
  if (timeZone === undefined) return utcDay;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(moment);
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    return new Date(Date.UTC(get('year'), get('month') - 1, get('day')));
  } catch {
    return utcDay;
  }
}

/** Splits "NAME;PARAM=x:VALUE" into its name, parameters and value. The value may hold colons. */
function splitLine(line: string): { name: string; params: Record<string, string>; value: string } | null {
  const colon = line.indexOf(':');
  if (colon < 1) return null;
  const [rawName, ...rawParams] = line.slice(0, colon).split(';');
  const params: Record<string, string> = {};
  for (const param of rawParams) {
    const equals = param.indexOf('=');
    if (equals > 0) params[param.slice(0, equals).toUpperCase()] = param.slice(equals + 1);
  }
  return { name: rawName.toUpperCase(), params, value: line.slice(colon + 1) };
}

/**
 * Every event in the file that has an id, a title and a date. Events
 * missing any of those are skipped, since they cannot become a task.
 */
export function parseIcs(text: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  let current: { uid?: string; title?: string; start?: Date | null; timeZone?: string; categories: string[]; description?: string } | null = null;

  for (const line of unfold(text)) {
    const upper = line.trim().toUpperCase();
    if (upper === 'BEGIN:VEVENT') {
      current = { categories: [] };
      continue;
    }
    if (upper === 'END:VEVENT') {
      if (current?.uid && current.title && current.start) {
        const event: CalendarEvent = { uid: current.uid, title: current.title, start: current.start, categories: current.categories };
        // Only a timed value has a zone to keep; a date-only value is a whole day.
        if (current.timeZone) event.timeZone = current.timeZone;
        // Only carry a description when Moodle actually wrote one; an empty
        // DESCRIPTION: line stays undefined so callers can tell "none" apart.
        if (current.description) event.description = current.description;
        events.push(event);
      }
      current = null;
      continue;
    }
    if (current === null) continue;

    const parts = splitLine(line);
    if (!parts) continue;
    if (parts.name === 'UID') current.uid = parts.value.trim();
    else if (parts.name === 'SUMMARY') current.title = unescape(parts.value);
    else if (parts.name === 'DTSTART') {
      // A TZID only means something on a timed value (#253).
      const timeZone = /T/.test(parts.value) ? parts.params.TZID : undefined;
      current.start = parseIcsDate(parts.value, timeZone);
      current.timeZone = timeZone;
    }
    else if (parts.name === 'DESCRIPTION') {
      const description = unescape(parts.value);
      if (description !== '') current.description = description;
    } else if (parts.name === 'CATEGORIES') {
      current.categories.push(...parts.value.split(/(?<!\\),/).map(unescape).filter(Boolean));
    }
  }
  return events;
}
