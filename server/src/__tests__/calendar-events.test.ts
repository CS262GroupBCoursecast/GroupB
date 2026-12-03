import { localCalendarDate, parseIcs, parseIcsDate, type CalendarEvent } from '../calendar/ics';
import { buildProposals, matchCourse, semesterStart, taskTitle, weekOf } from '../calendar/proposals';
import { resolveSemesterStart } from '../weeks';

/**
 * US-49 (#165): reading a Moodle calendar and turning its events into tasks
 * to review. The calendar below is shaped like Moodle's export: CRLF lines,
 * a folded long line, escaped text, and the course in CATEGORIES.
 */

const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Moodle Pty Ltd//NONSGML Moodle Version 2024100700//EN',
  'BEGIN:VEVENT',
  'UID:101@moodle.calvin.edu',
  'SUMMARY:Lab 3 is due',
  'DTSTART:20261007T055900Z',
  'CATEGORIES:CS262-A FA26',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:102@moodle.calvin.edu',
  'SUMMARY:Problem set 4\\, parts A and B',
  'DTSTART;VALUE=DATE:20261020',
  'CATEGORIES:MATH251-B FA26',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:103@moodle.calvin.edu',
  'SUMMARY:A very long title that Moodle folds onto a',
  '  second line',
  'DTSTART;TZID=America/Detroit:20261103T235900',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'SUMMARY:No id, so skipped',
  'DTSTART:20261007T055900Z',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:105@moodle.calvin.edu',
  'SUMMARY:No date, so skipped',
  'END:VEVENT',
  'END:VCALENDAR',
  '',
].join('\r\n');

describe('parseIcsDate', () => {
  it.each([
    ['20261007T055900Z', '2026-10-07T05:59:00.000Z'],
    ['20261103T235900', '2026-11-03T23:59:00.000Z'],
    ['20261020', '2026-10-20T00:00:00.000Z'],
  ])('reads %s', (value, iso) => {
    expect(parseIcsDate(value)?.toISOString()).toBe(iso);
  });

  it.each(['', 'tomorrow', '2026-10-20', '20261320', '20260231', '20261007T256000Z'])('refuses %p', (value) => {
    expect(parseIcsDate(value)).toBeNull();
  });

  // #253: Moodle writes a TZID on timed values. 23:59 in Detroit is 04:59 UTC
  // the next day once daylight saving has ended.
  it('reads a timed value in its own time zone', () => {
    expect(parseIcsDate('20261103T235900', 'America/Detroit')?.toISOString()).toBe('2026-11-04T04:59:00.000Z');
  });

  it('keeps a date-only value at UTC midnight even with a zone', () => {
    expect(parseIcsDate('20261020', 'America/Detroit')?.toISOString()).toBe('2026-10-20T00:00:00.000Z');
  });

  it('falls back to UTC when the zone is not one this runtime knows', () => {
    expect(parseIcsDate('20261103T235900', 'Not/AZone')).toBeNull();
  });
});

describe('localCalendarDate (#253)', () => {
  it('keeps a late-evening deadline on its own calendar day', () => {
    // 04:59 UTC on 4 November is still 23:59 on 3 November in Detroit.
    expect(localCalendarDate(new Date('2026-11-04T04:59:00Z'), 'America/Detroit').toISOString()).toBe(
      '2026-11-03T00:00:00.000Z'
    );
  });

  it('uses the UTC day when there is no zone', () => {
    expect(localCalendarDate(new Date('2026-11-04T04:59:00Z')).toISOString()).toBe('2026-11-04T00:00:00.000Z');
  });

  it('falls back to the UTC day for a zone this runtime does not know', () => {
    expect(localCalendarDate(new Date('2026-11-04T04:59:00Z'), 'Not/AZone').toISOString()).toBe(
      '2026-11-04T00:00:00.000Z'
    );
  });
});

describe('parseIcs', () => {
  const events = parseIcs(ICS);

  it('reads every event that has an id, a title and a date, and skips the rest', () => {
    expect(events.map((e) => e.uid)).toEqual(['101@moodle.calvin.edu', '102@moodle.calvin.edu', '103@moodle.calvin.edu']);
  });

  it('reads the title, the date and the course', () => {
    expect(events[0]).toEqual({
      uid: '101@moodle.calvin.edu',
      title: 'Lab 3 is due',
      start: new Date('2026-10-07T05:59:00Z'),
      categories: ['CS262-A FA26'],
    });
  });

  it('undoes escaped commas', () => {
    expect(events[1].title).toBe('Problem set 4, parts A and B');
  });

  it('joins a folded line back together', () => {
    expect(events[2].title).toBe('A very long title that Moodle folds onto a second line');
  });

  it('reads a TZID and the moment it stands for (#253)', () => {
    expect(events[2].timeZone).toBe('America/Detroit');
    expect(events[2].start.toISOString()).toBe('2026-11-04T04:59:00.000Z');
  });

  it('leaves the zone off a UTC or date-only value', () => {
    expect(events[0].timeZone).toBeUndefined();
    expect(events[1].timeZone).toBeUndefined();
  });

  it('reads plain LF line endings too', () => {
    expect(parseIcs(ICS.replace(/\r\n/g, '\n'))).toHaveLength(3);
  });

  it('reads nothing from a calendar with no events', () => {
    expect(parseIcs('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n')).toEqual([]);
  });

  it('splits several categories', () => {
    const [event] = parseIcs('BEGIN:VEVENT\nUID:1\nSUMMARY:x\nDTSTART:20261007\nCATEGORIES:CS262,Team\nEND:VEVENT');
    expect(event.categories).toEqual(['CS262', 'Team']);
  });
});

// #248 option c: Moodle's DESCRIPTION is what an assignment is about. It is
// often empty (attendance, quiz closes) and sometimes long and folded.
describe('parseIcs descriptions', () => {
  const one = (lines: string[]) => parseIcs(['BEGIN:VEVENT', 'UID:1', 'SUMMARY:Lab 3', 'DTSTART:20261007', ...lines, 'END:VEVENT'].join('\r\n'))[0];

  it('reads a description', () => {
    expect(one(['DESCRIPTION:Solve the problems in the handout.']).description).toBe('Solve the problems in the handout.');
  });

  it('joins a folded description and undoes its escapes', () => {
    const event = one(['DESCRIPTION:Read chapter 5\\, then', '  answer the questions']);
    expect(event.description).toBe('Read chapter 5, then answer the questions');
  });

  it('turns an escaped newline into a space', () => {
    expect(one(['DESCRIPTION:Line one\\nLine two']).description).toBe('Line one Line two');
  });

  it('leaves the description undefined when Moodle wrote an empty one', () => {
    const event = one(['DESCRIPTION:']);
    expect(event.description).toBeUndefined();
    expect('description' in event).toBe(false);
  });

  it('leaves it undefined when there is no DESCRIPTION line at all', () => {
    expect(one([]).description).toBeUndefined();
  });
});

describe('weeks', () => {
  // Monday 16 November 2026 is in week 3, so week 1 began on Monday 2 November.
  const today = new Date('2026-11-18T15:00:00Z');

  it('counts week 1 back from the week it is now', () => {
    expect(semesterStart(3, today).toISOString()).toBe('2026-11-02T00:00:00.000Z');
  });

  it('treats a Sunday as the end of its week', () => {
    expect(semesterStart(3, new Date('2026-11-22T23:00:00Z')).toISOString()).toBe('2026-11-02T00:00:00.000Z');
  });

  it('puts a moment in its semester week', () => {
    const start = semesterStart(3, today);
    expect(weekOf(new Date('2026-11-02T00:00:00Z'), start)).toBe(1);
    expect(weekOf(new Date('2026-11-08T23:59:00Z'), start)).toBe(1);
    expect(weekOf(new Date('2026-11-09T00:00:00Z'), start)).toBe(2);
    expect(weekOf(new Date('2027-02-14T12:00:00Z'), start)).toBe(15);
  });

  it('is null before week 1 or after week 15', () => {
    const start = semesterStart(3, today);
    expect(weekOf(new Date('2026-11-01T23:00:00Z'), start)).toBeNull();
    expect(weekOf(new Date('2027-02-15T00:00:00Z'), start)).toBeNull();
  });

  // #253: once the student has said when the semester began, week 1 comes
  // from that date instead of being counted back from the current week.
  it('uses the stored start date when there is one', () => {
    const semester = { currentWeek: 3, semesterStartDate: '2026-09-07' };
    expect(resolveSemesterStart(semester, today).toISOString()).toBe('2026-09-07T00:00:00.000Z');
  });

  it('falls back to the current week when there is no start date', () => {
    expect(resolveSemesterStart({ currentWeek: 3 }, today).toISOString()).toBe('2026-11-02T00:00:00.000Z');
  });

  it('falls back when the stored date is not real', () => {
    expect(resolveSemesterStart({ currentWeek: 3, semesterStartDate: '2026-02-30' }, today).toISOString()).toBe(
      '2026-11-02T00:00:00.000Z'
    );
  });
});

describe('matchCourse', () => {
  const courses = [
    { id: 'cs262', code: 'CS 262' },
    { id: 'math251', code: 'MATH 251' },
    { id: 'cs26', code: 'CS 26' },
  ];
  const event = (categories: string[], title = 'Lab') => ({ uid: 'x', title, start: new Date(), categories });

  it("matches Moodle's short name in CATEGORIES, whatever its spacing", () => {
    expect(matchCourse(event(['CS262-A FA26']), courses)).toBe('cs262');
    expect(matchCourse(event(['math 251 b']), courses)).toBe('math251');
  });

  it('does not let a shorter code match a longer one (CS 26 is not CS 262)', () => {
    expect(matchCourse(event(['CS262-A']), courses)).toBe('cs262');
    expect(matchCourse(event(['CS26-B']), courses)).toBe('cs26');
  });

  it('falls back to the title when CATEGORIES names no course', () => {
    expect(matchCourse(event([], 'MATH 251: Quiz 2 is due'), courses)).toBe('math251');
  });

  it('is null when nothing matches, so the student places it', () => {
    expect(matchCourse(event(['PHIL153']), courses)).toBeNull();
  });

  it('is null when two courses match, rather than guessing', () => {
    expect(matchCourse(event(['CS262 and MATH251 joint review']), courses)).toBeNull();
  });
});

describe('taskTitle', () => {
  it.each([
    ['Lab 3 is due', 'Lab 3'],
    ['Lab 3 due', 'Lab 3'],
    ['Essay 1 is due.', 'Essay 1'],
    ['Midterm 1', 'Midterm 1'],
    ['due', 'due'],
  ])('%p becomes %p', (eventTitle, title) => {
    expect(taskTitle(eventTitle)).toBe(title);
  });
});

describe('buildProposals', () => {
  const start = new Date('2026-09-01T00:00:00Z'); // a Tuesday is fine: weeks count from here
  const courses = [
    { id: 'cs262', code: 'CS 262' },
    { id: 'math251', code: 'MATH 251' },
  ];
  const at = (iso: string) => new Date(iso);
  const ev = (uid: string, title: string, iso: string, categories: string[] = []): CalendarEvent => ({
    uid,
    title,
    start: at(iso),
    categories,
  });
  const events = [
    ev('b', 'Lab 3 is due', '2026-09-20T10:00:00Z', ['CS262-A']), // week 3
    ev('a', 'Quiz 1 is due', '2026-09-03T10:00:00Z', ['MATH251']), // week 1
    ev('c', 'Club meeting', '2026-09-10T10:00:00Z'), // week 2, no course
    ev('d', 'Old', '2026-08-20T10:00:00Z', ['CS262']), // before week 1
    ev('e', 'Finals party', '2027-01-30T10:00:00Z', ['CS262']), // after week 15
  ];

  it('proposes each event as a task, soonest first, with its week and course', () => {
    const result = buildProposals(events, courses, [], new Set(), start);
    expect(result.proposals).toEqual([
      { eventId: 'a', title: 'Quiz 1', dueWeek: 1, courseId: 'math251', moodleCourse: 'MATH251', alreadyInSemester: false },
      { eventId: 'c', title: 'Club meeting', dueWeek: 2, courseId: null, moodleCourse: null, alreadyInSemester: false },
      { eventId: 'b', title: 'Lab 3', dueWeek: 3, courseId: 'cs262', moodleCourse: 'CS262-A', alreadyInSemester: false },
    ]);
  });

  it('counts the events outside weeks 1 to 15 instead of proposing them', () => {
    expect(buildProposals(events, courses, [], new Set(), start).outsideSemester).toBe(2);
  });

  it('leaves out events added before, and counts them', () => {
    const result = buildProposals(events, courses, [], new Set(['a', 'b']), start);
    expect(result.proposals.map((p) => p.eventId)).toEqual(['c']);
    expect(result.alreadyAdded).toBe(2);
  });

  it('marks an event the syllabus already added (same course, title and week)', () => {
    const tasks = [{ id: 't1', courseId: 'cs262', title: 'lab 3', dueWeek: 3 }];
    const lab = buildProposals(events, courses, tasks, new Set(), start).proposals.find((p) => p.eventId === 'b');
    expect(lab?.alreadyInSemester).toBe(true);
  });

  it('does not mark one in another week or course', () => {
    const tasks = [
      { id: 't1', courseId: 'cs262', title: 'Lab 3', dueWeek: 4 },
      { id: 't2', courseId: 'math251', title: 'Lab 3', dueWeek: 3 },
    ];
    const lab = buildProposals(events, courses, tasks, new Set(), start).proposals.find((p) => p.eventId === 'b');
    expect(lab?.alreadyInSemester).toBe(false);
  });

  // TJ's bug list: with every course exported at once, nothing said which Moodle
  // course an event came from, so same-named assignments could not be told apart.
  it("keeps Moodle's own name for the event's course, even when it matches none of the student's", () => {
    const other = [ev('z', 'Essay 1 is due', '2026-09-10T10:00:00Z', ['ENGL101-B FA26', 'Writing'])];
    const [proposal] = buildProposals(other, courses, [], new Set(), start).proposals;
    expect(proposal.courseId).toBeNull();
    expect(proposal.moodleCourse).toBe('ENGL101-B FA26');
  });

  it('proposes an event only once when the file repeats it', () => {
    const twice = [events[0], events[0]];
    expect(buildProposals(twice, courses, [], new Set(), start).proposals).toHaveLength(1);
  });

  // #253: a Sunday 23:59 deadline in Detroit is Monday in UTC. It belongs to
  // the Sunday's week, not the next one.
  it('places a late-evening deadline by its own calendar day', () => {
    const weekOneStart = new Date('2026-11-02T00:00:00Z'); // a Monday
    const sunday: CalendarEvent = {
      uid: 'late',
      title: 'Essay 2 is due',
      start: new Date('2026-11-09T04:59:00Z'), // 23:59 Sunday 8 November in Detroit
      timeZone: 'America/Detroit',
      categories: ['CS262'],
    };
    const [proposal] = buildProposals([sunday], courses, [], new Set(), weekOneStart).proposals;
    expect(proposal.dueWeek).toBe(1);
  });
});
