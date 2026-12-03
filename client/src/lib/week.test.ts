import { currentWeekFrom, isIsoDate, mondayOf, parseIsoDate, semesterStartFromDate, toIsoDate } from './week';

/**
 * #259: the week follows the calendar once the student says when their
 * semester began. Weeks are Monday to Sunday, so week 1 is the Monday of the
 * week holding the start date. These mirror the server's weeks.test.ts.
 */

describe('parseIsoDate', () => {
  it('reads a real date as midnight UTC', () => {
    expect(parseIsoDate('2026-09-02')?.toISOString()).toBe('2026-09-02T00:00:00.000Z');
  });

  it.each(['2026-9-2', '02-09-2026', '2026-13-01', '2026-02-30', 'not a date', ''])('refuses %j', (value) => {
    expect(parseIsoDate(value)).toBeNull();
    expect(isIsoDate(value)).toBe(false);
  });

  it('accepts a real date', () => {
    expect(isIsoDate('2026-12-17')).toBe(true);
  });
});

describe('toIsoDate', () => {
  it('writes a date as YYYY-MM-DD in UTC', () => {
    expect(toIsoDate(new Date('2026-09-02T23:30:00Z'))).toBe('2026-09-02');
  });
});

describe('mondayOf', () => {
  it('returns the Monday of the week a moment falls in', () => {
    // 2026-09-02 is a Wednesday; its Monday is 2026-08-31.
    expect(mondayOf(new Date('2026-09-02T15:00:00Z')).toISOString()).toBe('2026-08-31T00:00:00.000Z');
  });

  it('keeps a Monday as itself and a Sunday in the week that began six days before', () => {
    expect(mondayOf(new Date('2026-09-07T00:00:00Z')).toISOString()).toBe('2026-09-07T00:00:00.000Z');
    expect(mondayOf(new Date('2026-09-13T23:59:00Z')).toISOString()).toBe('2026-09-07T00:00:00.000Z');
  });
});

describe('semesterStartFromDate', () => {
  it('anchors week 1 to the Monday of the start date week', () => {
    expect(semesterStartFromDate('2026-09-02')?.toISOString()).toBe('2026-08-31T00:00:00.000Z');
  });

  it('is null for a date that is not real', () => {
    expect(semesterStartFromDate('2026-02-30')).toBeNull();
  });
});

describe('currentWeekFrom', () => {
  const start = '2026-09-02'; // week 1 = Mon 2026-08-31 .. Sun 2026-09-06

  it.each([
    ['the start date itself', '2026-09-02', 1],
    ['the Sunday that ends week 1', '2026-09-06', 1],
    ['the Monday that begins week 2', '2026-09-07', 2],
    ['a mid-December due date', '2026-12-17', 15],
  ])('puts %s in week %i', (_case, day, week) => {
    expect(currentWeekFrom(start, new Date(`${day}T12:00:00Z`))).toBe(week);
  });

  it('clamps a date before the semester to week 1', () => {
    expect(currentWeekFrom(start, new Date('2026-08-01T12:00:00Z'))).toBe(1);
  });

  it('clamps a date after week 15 to week 15', () => {
    expect(currentWeekFrom(start, new Date('2027-06-01T12:00:00Z'))).toBe(15);
  });

  it('is null when the start date is not real', () => {
    expect(currentWeekFrom('2026-02-30', new Date('2026-09-02T12:00:00Z'))).toBeNull();
  });
});
