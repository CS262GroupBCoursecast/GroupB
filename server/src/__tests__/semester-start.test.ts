import { resetDb } from '../data/db';
import { DatabaseError } from '../data/database-error';
import { MemoryStore } from '../data/memory-store';
import { SupabaseStore } from '../data/supabase-store';
import { currentWeekFrom } from '../weeks';
import { withSample, signedIn, type Api } from '../testing/session';

let api: Api;
beforeAll(async () => {
  api = await signedIn(); // every route outside /api/auth needs a session
});

beforeEach(async () => { resetDb(); await withSample(api); });

/**
 * #259: the student says when their semester began, and the server works out
 * which week it is now from that date.
 */

describe('PATCH /semester sets the semester start date', () => {
  it('saves the date and returns it with the whole semester', async () => {
    const res = await api.patch('/semester').send({ semesterStartDate: '2026-09-02' });

    expect(res.status).toBe(200);
    expect(res.body.semesterStartDate).toBe('2026-09-02');
    expect(res.body.label).toBe('Fall 2026');
    expect(res.body.tasks).toHaveLength(36);
  });

  it('keeps the date for the next request', async () => {
    await api.patch('/semester').send({ semesterStartDate: '2026-09-02' });
    const res = await api.get('/semester');
    expect(res.body.semesterStartDate).toBe('2026-09-02');
  });

  it('works out the current week from the date', async () => {
    const res = await api.patch('/semester').send({ semesterStartDate: '2026-09-02' });
    expect(res.body.currentWeek).toBe(currentWeekFrom('2026-09-02', new Date()));
    expect(res.body.currentWeek).toBeGreaterThanOrEqual(1);
    expect(res.body.currentWeek).toBeLessThanOrEqual(15);
  });

  it('clamps a semester that began long ago to week 15', async () => {
    const res = await api.patch('/semester').send({ semesterStartDate: '2020-01-06' });
    expect(res.body.currentWeek).toBe(15);
  });

  it('clamps a semester that has not begun to week 1', async () => {
    const res = await api.patch('/semester').send({ semesterStartDate: '2030-01-07' });
    expect(res.body.currentWeek).toBe(1);
  });

  it('clears the date with null and goes back to the shared week', async () => {
    await api.patch('/semester').send({ semesterStartDate: '2026-09-02' });
    const res = await api.patch('/semester').send({ semesterStartDate: null });

    expect(res.status).toBe(200);
    expect(res.body.semesterStartDate).toBeNull();
    expect(res.body.currentWeek).toBe(3);
  });

  it('saves the date and the weekly capacity together', async () => {
    const res = await api.patch('/semester').send({ weeklyCapacity: 20, semesterStartDate: '2026-09-02' });

    expect(res.status).toBe(200);
    expect(res.body.weeklyCapacity).toBe(20);
    expect(res.body.semesterStartDate).toBe('2026-09-02');
  });

  it.each([
    ['not a date', 'soon'],
    ['the wrong shape', '09/02/2026'],
    ['an impossible day', '2026-02-30'],
    ['a number', 20260902],
  ])('refuses a start date that is %s, and changes nothing', async (_case, value) => {
    const res = await api.patch('/semester').send({ semesterStartDate: value });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'semesterStartDate must be a real date, as YYYY-MM-DD, or null' });
    expect((await api.get('/semester')).body.semesterStartDate).toBeNull();
  });
});

describe("#259: the in-memory store keeps each student's start date", () => {
  it('returns the date and the week it implies', async () => {
    const store = new MemoryStore();
    await store.updateSemester('student-a', { semesterStartDate: '2026-09-02' });
    const semester = await store.getSemester('student-a');

    expect(semester.semesterStartDate).toBe('2026-09-02');
    expect(semester.currentWeek).toBe(currentWeekFrom('2026-09-02', new Date()));
  });

  it("keeps one student's date away from another", async () => {
    const store = new MemoryStore();
    await store.updateSemester('student-a', { semesterStartDate: '2026-09-02' });

    expect((await store.getSemester('student-b')).semesterStartDate).toBeNull();
  });

  it('falls back to the shared week when there is no date', async () => {
    const semester = await new MemoryStore().getSemester('student-a');
    expect(semester.semesterStartDate).toBeNull();
    expect(semester.currentWeek).toBe(3);
  });
});

describe('#259: the Supabase store keeps the start date in student settings', () => {
  function storeWithFakeDatabase(updateError: { message: string } | null, capacity: number | null = 12) {
    const upsert = jest.fn().mockResolvedValue({ error: updateError });
    const maybeSingle = jest.fn().mockResolvedValue({
      data: capacity === null ? null : { weekly_capacity: capacity },
      error: null,
    });
    const client = {
      from: jest.fn().mockReturnValue({
        upsert,
        select: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ maybeSingle }) }),
      }),
    };
    const store = new SupabaseStore('https://example.supabase.co', 'fake-test-key');
    (store as unknown as { client: unknown }).client = client;
    return { store, client, upsert };
  }

  it('keeps the saved capacity when only the date changes', async () => {
    const { store, upsert } = storeWithFakeDatabase(null, 12);
    const saved = { label: 'Fall 2026', currentWeek: 3, semesterStartDate: '2026-09-02', weeklyCapacity: 12, semesterWeeks: 15, courses: [], tasks: [] };
    jest.spyOn(store, 'getSemester').mockResolvedValue(saved);

    await expect(store.updateSemester('student-a', { semesterStartDate: '2026-09-02' })).resolves.toEqual(saved);
    expect(upsert).toHaveBeenCalledWith(
      { user_id: 'student-a', weekly_capacity: 12, semester_start_date: '2026-09-02' },
      { onConflict: 'user_id' }
    );
  });

  it('uses the default capacity when the student has no settings row yet', async () => {
    const { store, upsert } = storeWithFakeDatabase(null, null);
    jest.spyOn(store, 'getSemester').mockResolvedValue({
      label: 'Fall 2026', currentWeek: 3, semesterStartDate: '2026-09-02', weeklyCapacity: 15, semesterWeeks: 15, courses: [], tasks: [],
    });

    await store.updateSemester('student-a', { semesterStartDate: '2026-09-02' });
    expect(upsert).toHaveBeenCalledWith(
      { user_id: 'student-a', weekly_capacity: 15, semester_start_date: '2026-09-02' },
      { onConflict: 'user_id' }
    );
  });

  it('turns a failed update into a DatabaseError', async () => {
    const { store } = storeWithFakeDatabase({ message: 'Connection failed' });
    await expect(store.updateSemester('student-a', { semesterStartDate: '2026-09-02' })).rejects.toBeInstanceOf(DatabaseError);
  });
});
