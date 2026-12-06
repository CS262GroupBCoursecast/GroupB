import { MAX_SCHEDULED, planStartReminders, weekOneMonday } from './reminders';
import { Semester, Task } from './types';

/**
 * #250: a reminder in the week a big assignment should start. The phone
 * schedules them itself, so this is all worked out on the phone: which
 * assignments need starting early (earlierStart, #245), which day that week
 * begins, and what the reminder says.
 *
 * The semester below began on Monday 31 August 2026, so week 6 begins Monday
 * 5 October. Dates are local time, like the phone's own clock.
 */

const task = (over: Partial<Task>): Task => ({
  id: 't',
  courseId: 'c1',
  title: 'Project',
  dueWeek: 8,
  estimatedHours: 12,
  spreadWeeks: 3, // weeks 6, 7 and 8, so it should start in week 6
  done: false,
  ...over,
});

const semester = (over: Partial<Semester> = {}): Semester => ({
  label: 'Fall 2026',
  currentWeek: 3,
  semesterStartDate: '2026-08-31',
  weeklyCapacity: 30,
  courses: [{ id: 'c1', code: 'CS 262', name: 'Software Engineering', attendance: null }],
  tasks: [task({})],
  ...over,
});

const NOW = new Date(2026, 8, 16, 12, 0); // Wednesday 16 September 2026, week 3

describe('weekOneMonday', () => {
  it('is the Monday of the week the start date falls in', () => {
    expect(weekOneMonday(semester({ semesterStartDate: '2026-09-02' }), NOW)).toEqual(new Date(2026, 7, 31));
  });

  it('counts back from the current week when no start date was given', () => {
    // Week 3 now, so week 1 began two Mondays before this week's Monday (14 September).
    expect(weekOneMonday(semester({ semesterStartDate: null }), NOW)).toEqual(new Date(2026, 7, 31));
  });
});

describe('planStartReminders (#250)', () => {
  it('reminds at 9 am on the Monday of the week a big assignment should start', () => {
    const [reminder] = planStartReminders(semester(), NOW);
    expect(reminder).toEqual({
      taskId: 't',
      date: new Date(2026, 9, 5, 9, 0), // Monday 5 October, week 6
      title: 'Start Project this week',
      body: 'CS 262 · about 12 hours, due in week 8',
    });
  });

  it('says "about 1 hour" for a small one, rounding to whole hours', () => {
    const [reminder] = planStartReminders(semester({ tasks: [task({ estimatedHours: 0.6 })] }), NOW);
    expect(reminder.body).toBe('CS 262 · about 1 hour, due in week 8');
  });

  it('leaves out work that needs no early start, is done, or has no estimate', () => {
    const tasks = [
      task({ id: 'small', spreadWeeks: 1, estimatedHours: 2 }),
      task({ id: 'done', done: true }),
      task({ id: 'unestimated', estimatedHours: null }),
    ];
    expect(planStartReminders(semester({ tasks }), NOW)).toEqual([]);
  });

  it('skips a start week whose Monday morning has passed', () => {
    const tasks = [task({ id: 'late', dueWeek: 5 })]; // should start in week 3, this week
    expect(planStartReminders(semester({ tasks }), NOW)).toEqual([]);
  });

  it('puts the soonest first, and keeps at most the number a phone allows', () => {
    const tasks = Array.from({ length: 70 }, (_, i) =>
      task({ id: `t${i}`, title: `Paper ${i}`, dueWeek: 15 - (i % 5) })
    );
    const planned = planStartReminders(semester({ tasks }), NOW);
    expect(planned).toHaveLength(MAX_SCHEDULED);
    expect(MAX_SCHEDULED).toBe(64);
    const times = planned.map((r) => r.date.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(planned[0].date).toEqual(new Date(2026, 9, 26, 9, 0)); // due week 11, start week 9
  });

  it("uses a week's own hours, the same as the Forecast bars", () => {
    // 12 hours due in week 8, all in that week: with 30 hours free it needs no early start,
    // but with only 3 hours in week 8 it needs 4 weeks, so it starts in week 5.
    const tasks = [task({ spreadWeeks: 1 })];
    expect(planStartReminders(semester({ tasks }), NOW)).toEqual([]);
    const tight = planStartReminders(semester({ tasks, weekHours: [{ week: 8, hours: 3 }] }), NOW);
    expect(tight.map((r) => r.date)).toEqual([new Date(2026, 8, 28, 9, 0)]); // Monday 28 September, week 5
  });
});
