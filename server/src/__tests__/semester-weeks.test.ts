import { resetDb } from '../data/db';
import { SupabaseStore } from '../data/supabase-store';
import { buildProposals } from '../calendar/proposals';
import { findChanges } from '../calendar/changes';
import { buildPrompt, parseReading } from '../ai/syllabus-reading';
import { isValidSemesterWeeks, isWeekIn } from '../rules';
import { currentWeekFrom, weekOf } from '../weeks';
import { withSample, signedIn, type Api } from '../testing/session';

let api: Api;
beforeAll(async () => {
  api = await signedIn(); // every route outside /api/auth needs a session
});

beforeEach(async () => { resetDb(); await withSample(api); });

/**
 * #320: a semester can have any length from 1 to 30 weeks, 15 until the
 * student says otherwise. Every week the server checks uses the student's
 * own length, and assignments past a shortened end are kept.
 */

describe('the rules', () => {
  it.each([1, 10, 15, 30])('accepts a semester of %i weeks', (weeks) => {
    expect(isValidSemesterWeeks(weeks)).toBe(true);
  });

  it.each([0, 31, 2.5, -3, '10', null])('refuses %p as a semester length', (weeks) => {
    expect(isValidSemesterWeeks(weeks)).toBe(false);
  });

  it('checks a week against the semester it is in', () => {
    expect(isWeekIn(10, 10)).toBe(true);
    expect(isWeekIn(11, 10)).toBe(false);
    expect(isWeekIn(0, 10)).toBe(false);
    expect(isWeekIn(3.5, 10)).toBe(false);
  });

  it('keeps the current week inside a short or a long semester', () => {
    const today = new Date('2026-12-08T12:00:00Z'); // week 15 of a semester that began 1 September
    expect(currentWeekFrom('2026-09-01', today)).toBe(15);
    expect(currentWeekFrom('2026-09-01', today, 10)).toBe(10);
    expect(currentWeekFrom('2026-09-01', new Date('2027-01-12T12:00:00Z'), 20)).toBe(20);
    expect(currentWeekFrom('2026-09-01', new Date('2026-12-30T12:00:00Z'), 20)).toBe(18);
  });

  it('places a moment in a week only inside the semester', () => {
    const start = new Date('2026-08-31T00:00:00Z');
    const week18 = new Date('2026-12-29T12:00:00Z');
    expect(weekOf(week18, start)).toBeNull();
    expect(weekOf(week18, start, 20)).toBe(18);
    expect(weekOf(week18, start, 17)).toBeNull();
  });
});

describe('PATCH /semester sets the semester length', () => {
  it('is 15 weeks until the student says otherwise', async () => {
    const res = await api.get('/semester');
    expect(res.body.semesterWeeks).toBe(15);
  });

  it('saves a length and returns it with the whole semester', async () => {
    const res = await api.patch('/semester').send({ semesterWeeks: 10 });
    expect(res.status).toBe(200);
    expect(res.body.semesterWeeks).toBe(10);
    expect((await api.get('/semester')).body.semesterWeeks).toBe(10);
  });

  it('keeps the current week inside a shorter semester', async () => {
    await api.patch('/semester').send({ semesterStartDate: '2026-01-05' });
    const res = await api.patch('/semester').send({ semesterWeeks: 4 });
    expect(res.body.currentWeek).toBeLessThanOrEqual(4);
  });

  it('keeps the assignments due after a shortened end', async () => {
    const before = (await api.get('/semester')).body.tasks.length;
    const res = await api.patch('/semester').send({ semesterWeeks: 10 });
    expect(res.body.tasks).toHaveLength(before);
    expect(res.body.tasks.some((task: { dueWeek: number }) => task.dueWeek > 10)).toBe(true);
  });

  it('saves the length with the start date and the hours in one request', async () => {
    const res = await api.patch('/semester').send({ semesterStartDate: '2026-09-01', semesterWeeks: 16, weeklyCapacity: 12 });
    expect(res.body).toMatchObject({ semesterStartDate: '2026-09-01', semesterWeeks: 16, weeklyCapacity: 12 });
  });

  it.each([0, 31, 2.5, '10', null])('refuses %p, and changes nothing', async (weeks) => {
    const res = await api.patch('/semester').send({ semesterWeeks: weeks });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('semesterWeeks must be a whole number of weeks from 1 to 30');
    expect((await api.get('/semester')).body.semesterWeeks).toBe(15);
  });
});

describe('weeks the server checks follow the student\'s length', () => {
  const courseId = async () => (await api.get('/semester')).body.courses[0].id as string;

  it('adds a task in week 20 of a 20-week semester, and refuses week 21', async () => {
    await api.patch('/semester').send({ semesterWeeks: 20 });
    const course = await courseId();
    const ok = await api.post('/tasks').send({ tasks: [{ courseId: course, title: 'Long paper', dueWeek: 20, estimatedHours: 5 }] });
    expect(ok.status).toBe(201);
    const late = await api.post('/tasks').send({ tasks: [{ courseId: course, title: 'Too late', dueWeek: 21, estimatedHours: 5 }] });
    expect(late.status).toBe(400);
    expect(late.body.error).toBe('Task 1: dueWeek must be a whole number from 1 to 20');
  });

  it('refuses a new task past the end of a shorter semester', async () => {
    await api.patch('/semester').send({ semesterWeeks: 8 });
    const course = await courseId();
    const res = await api.post('/tasks').send({ tasks: [{ courseId: course, title: 'Final', dueWeek: 9, estimatedHours: 5 }] });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Task 1: dueWeek must be a whole number from 1 to 8');
  });

  it('moves a task only to a week inside the semester', async () => {
    await api.patch('/semester').send({ semesterWeeks: 8 });
    const task = (await api.get('/semester')).body.tasks[0];
    expect((await api.patch(`/tasks/${task.id}`).send({ dueWeek: 8 })).status).toBe(200);
    const res = await api.patch(`/tasks/${task.id}`).send({ dueWeek: 9 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('dueWeek must be a whole number from 1 to 8');
  });

  it('still lets a task past a shortened end be finished', async () => {
    await api.patch('/semester').send({ semesterWeeks: 10 });
    const late = (await api.get('/semester')).body.tasks.find((task: { dueWeek: number }) => task.dueWeek > 10);
    const res = await api.patch(`/tasks/${late.id}`).send({ done: true });
    expect(res.status).toBe(200);
    expect(res.body.done).toBe(true);
  });

  it('gives one week its own hours only inside the semester', async () => {
    await api.patch('/semester').send({ semesterWeeks: 20 });
    expect((await api.patch('/semester/weeks/18').send({ hours: 12 })).status).toBe(200);
    await api.patch('/semester').send({ semesterWeeks: 12 });
    const res = await api.patch('/semester/weeks/13').send({ hours: 12 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('week must be a whole number from 1 to 12');
  });
});

describe('the Moodle calendar uses the length', () => {
  const start = new Date('2026-08-31T00:00:00Z');
  const event = { uid: 'e1', title: 'Paper due', categories: [], start: new Date('2026-12-29T15:00:00Z'), timeZone: null, description: null };

  it('offers an event in week 18 of a 20-week semester, and skips it in a 15-week one', () => {
    const courses = [{ id: 'c1', code: 'CS 262' }];
    expect(buildProposals([event as never], courses, [], new Set(), start).outsideSemester).toBe(1);
    const long = buildProposals([event as never], courses, [], new Set(), start, 20);
    expect(long.outsideSemester).toBe(0);
    expect(long.proposals[0].dueWeek).toBe(18);
  });

  it('reports a moved event as removed when it falls past the semester', () => {
    const imports = [{ eventId: 'e1', taskId: 't1', dueWeek: 14 }];
    const tasks = [{ id: 't1', title: 'Paper', dueWeek: 14 }];
    expect(findChanges([event as never], imports as never, tasks, start)).toEqual([
      { kind: 'removed', eventId: 'e1', taskId: 't1', title: 'Paper', week: 14 },
    ]);
    expect(findChanges([event as never], imports as never, tasks, start, 20)).toEqual([
      { kind: 'moved', eventId: 'e1', taskId: 't1', title: 'Paper', fromWeek: 14, toWeek: 18 },
    ]);
  });
});

describe('reading a syllabus with AI uses the length', () => {
  it('asks for weeks inside the semester', () => {
    expect(buildPrompt('Week 1: Lab')).toContain('a whole number from 1 to 15.');
    expect(buildPrompt('Week 1: Lab', 20)).toContain('a whole number from 1 to 20.');
  });

  it('keeps a week inside the semester and blanks one outside it', () => {
    const answer = JSON.stringify({ assignments: [{ title: 'Paper', dueWeek: 18, estimatedHours: null }] });
    expect(parseReading(answer).assignments[0].dueWeek).toBeNull();
    expect(parseReading(answer, 20).assignments[0].dueWeek).toBe(18);
  });
});

describe('the Supabase store keeps the length in student settings', () => {
  function storeWithFakeDatabase(saved: { weekly_capacity: number; semester_weeks?: number } | null) {
    const upsert = jest.fn().mockResolvedValue({ error: null });
    const maybeSingle = jest.fn().mockResolvedValue({ data: saved, error: null });
    const select = jest.fn().mockReturnValue({ eq: () => ({ maybeSingle }) });
    const client = { from: jest.fn().mockReturnValue({ upsert, select }) };
    const store = new SupabaseStore('https://example.supabase.co', 'fake-test-key');
    (store as unknown as { client: unknown }).client = client;
    return { store, upsert, select };
  }

  it('writes semester_weeks, keeping the saved hours', async () => {
    const { store, upsert } = storeWithFakeDatabase({ weekly_capacity: 12 });
    jest.spyOn(store, 'getSemester').mockResolvedValue({} as never);
    await store.updateSemester('student-a', { semesterWeeks: 10 });
    expect(upsert).toHaveBeenCalledWith({ user_id: 'student-a', semester_weeks: 10, weekly_capacity: 12 }, { onConflict: 'user_id' });
  });

  it('reads the length, and 15 when the student has no settings yet', async () => {
    expect(await storeWithFakeDatabase({ weekly_capacity: 12, semester_weeks: 10 }).store.getSemesterWeeks('student-a')).toBe(10);
    expect(await storeWithFakeDatabase(null).store.getSemesterWeeks('student-a')).toBe(15);
  });
});
