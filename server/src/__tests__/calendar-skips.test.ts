import express from 'express';
import request from 'supertest';
import { calendarRouter } from '../calendar/routes';
import { resetDb } from '../data/db';
import { MemoryStore } from '../data/memory-store';
import { SupabaseStore } from '../data/supabase-store';

/**
 * #254: a Moodle event the student removes while reviewing stays removed.
 * Before, removing it on the review screen saved nothing, so the next import
 * offered it again and Forecast kept counting it as new. Now the removed
 * events are sent with Add (or on their own), remembered, and left out of
 * the proposals and the new-event count, while every other event still comes
 * through. The student can bring one back: skipped events are sent apart, and
 * adding one forgets that it was skipped.
 *
 * Same fake calendar and fixed day as calendar-events-routes.test.ts:
 * Wednesday 18 November 2026, week 3 of the sample semester.
 */

const LINK = 'https://moodle.calvin.edu/calendar/export_execute.php?userid=1&authtoken=secret-token';
const TODAY = new Date('2026-11-18T15:00:00Z');

const event = (uid: string, summary: string, dtstart: string, category?: string) =>
  ['BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${summary}`, `DTSTART:${dtstart}`, ...(category ? [`CATEGORIES:${category}`] : []), 'END:VEVENT'];

const CALENDAR = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  ...event('e1', 'Lab 9 is due', '20261126T045900Z', 'CS262-A FA26'), // week 4
  ...event('e2', 'Quiz 3 is due', '20261203T045900Z', 'MATH251-B FA26'), // week 5
  ...event('e3', 'Club social', '20261119T230000Z'), // week 3, no course
  'END:VCALENDAR',
  '',
].join('\r\n');

const store = new MemoryStore();
let students = 0;
let userId = '';

async function appWith() {
  students += 1;
  userId = `skip-student-${students}`;
  await store.loadSample(userId);
  await store.updateSemester(userId, { semesterStartDate: '2026-11-02' });
  await store.saveCalendarLink(userId, LINK);
  const fetchFn = jest.fn(async () => new Response(CALENDAR, { status: 200 }));
  const small = express();
  small.use(express.json());
  small.use((_req, res, next) => {
    res.locals.session = { user: { id: userId } };
    next();
  });
  small.use('/calendar', calendarRouter(store, fetchFn as unknown as typeof fetch, () => ['moodle.calvin.edu'], () => TODAY));
  return request.agent(small);
}

const ids = (list: { eventId: string }[]) => list.map((p) => p.eventId);
const lab9 = { eventId: 'e1', courseId: 'cs262', title: 'Lab 9', dueWeek: 4 };

beforeEach(() => resetDb());

describe('skipping Moodle events (#254)', () => {
  it('does not offer a skipped event again, and lists it apart so it can be brought back', async () => {
    const api = await appWith();
    const saved = await api.post('/calendar/events').send({ tasks: [lab9], skipped: ['e3'] });
    expect(saved.status).toBe(201);

    const res = await api.get('/calendar/events');
    expect(ids(res.body.proposals)).toEqual(['e2']);
    expect(ids(res.body.skipped)).toEqual(['e3']);
    expect(res.body.skipped[0]).toMatchObject({ title: 'Club social', dueWeek: 3, courseId: null });
  });

  it('remembers skipped events when the student removed every event and added none', async () => {
    const api = await appWith();
    const saved = await api.post('/calendar/events').send({ tasks: [], skipped: ['e1', 'e2', 'e3'] });
    expect(saved.status).toBe(201);
    expect(saved.body.tasks).toEqual([]);
    expect((await api.get('/calendar/events')).body.proposals).toEqual([]);
  });

  it('stays skipped over repeated imports', async () => {
    const api = await appWith();
    await api.post('/calendar/events').send({ skipped: ['e2'] });
    for (let i = 0; i < 3; i += 1) {
      expect(ids((await api.get('/calendar/events')).body.proposals)).not.toContain('e2');
    }
  });

  it('leaves skipped events out of the new-event count on Forecast', async () => {
    const api = await appWith();
    expect((await api.get('/calendar/changes')).body.newEvents).toBe(3);
    await api.post('/calendar/events').send({ skipped: ['e3'] });
    expect((await api.get('/calendar/changes')).body.newEvents).toBe(2);
  });

  it('adding a skipped event brings it back as a task and forgets the skip', async () => {
    const api = await appWith();
    await api.post('/calendar/events').send({ skipped: ['e1'] });
    const res = await api.post('/calendar/events').send({ tasks: [lab9] });
    expect(res.status).toBe(201);
    await expect(store.listCalendarSkips(userId)).resolves.toEqual([]);
    const after = (await api.get('/calendar/events')).body;
    expect(ids(after.skipped)).toEqual([]);
    expect(after.alreadyAdded).toBe(1);
  });

  it("keeps one student's skips from another's", async () => {
    const sam = await appWith();
    await sam.post('/calendar/events').send({ skipped: ['e1'] });
    const alex = await appWith();
    expect(ids((await alex.get('/calendar/events')).body.proposals)).toContain('e1');
  });

  it('refuses skipped ids that are not a list of event ids (400), and saves nothing', async () => {
    const api = await appWith();
    for (const skipped of ['e1', [''], [3], [null]]) {
      const res = await api.post('/calendar/events').send({ tasks: [lab9], skipped });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/skipped/);
    }
    expect((await store.listTasks(userId, {})).some((t) => t.title === 'Lab 9')).toBe(false);
  });

  it('refuses an event that is both added and skipped (400)', async () => {
    const api = await appWith();
    const res = await api.post('/calendar/events').send({ tasks: [lab9], skipped: ['e1'] });
    expect(res.status).toBe(400);
    await expect(store.listCalendarSkips(userId)).resolves.toEqual([]);
  });

  it('still needs something to do', async () => {
    const api = await appWith();
    expect((await api.post('/calendar/events').send({ skipped: [] })).status).toBe(400);
  });
});

describe('the stores keep the skips', () => {
  it('the in-memory store records each event once, forgets on request, and keeps students apart', async () => {
    const memory = new MemoryStore();
    await memory.recordCalendarSkips('sam', ['e1', 'e2']);
    await memory.recordCalendarSkips('sam', ['e1']);
    await expect(memory.listCalendarSkips('sam')).resolves.toEqual(['e1', 'e2']);
    await memory.deleteCalendarSkips('sam', ['e1']);
    await expect(memory.listCalendarSkips('sam')).resolves.toEqual(['e2']);
    await expect(memory.listCalendarSkips('alex')).resolves.toEqual([]);
  });

  describe('the Supabase store', () => {
    let calls: { url: URL; method: string; body: unknown }[];
    beforeEach(() => {
      calls = [];
      jest.spyOn(global, 'fetch').mockImplementation(async (input, options) => {
        const url = new URL(String(input));
        const method = options?.method ?? 'GET';
        calls.push({ url, method, body: options?.body ? JSON.parse(String(options.body)) : null });
        return new Response(JSON.stringify(method === 'GET' ? [{ event_uid: 'e1' }] : []), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
    });
    afterEach(() => jest.restoreAllMocks());
    const supabase = () => new SupabaseStore('https://example.supabase.co', 'fake-test-key');

    it("reads only that student's skips", async () => {
      await expect(supabase().listCalendarSkips('alice')).resolves.toEqual(['e1']);
      expect(calls[0].url.pathname).toMatch(/calendar_skips$/);
      expect(calls[0].url.searchParams.get('user_id')).toBe('eq.alice');
    });

    it('upserts on the student and event', async () => {
      await supabase().recordCalendarSkips('alice', ['e1']);
      const write = calls.find((c) => c.method === 'POST')!;
      expect(write.url.pathname).toMatch(/calendar_skips$/);
      expect(write.url.searchParams.get('on_conflict')).toBe('user_id,event_uid');
      expect(write.body).toEqual([{ user_id: 'alice', event_uid: 'e1' }]);
    });

    it("forgets only that student's named events", async () => {
      await supabase().deleteCalendarSkips('alice', ['e1', 'e2']);
      const del = calls.find((c) => c.method === 'DELETE')!;
      expect(del.url.searchParams.get('user_id')).toBe('eq.alice');
      expect(del.url.searchParams.get('event_uid')).toBe('in.(e1,e2)');
    });

    it('sends nothing when there is nothing to record or forget', async () => {
      await supabase().recordCalendarSkips('alice', []);
      await supabase().deleteCalendarSkips('alice', []);
      expect(calls).toHaveLength(0);
    });
  });
});
