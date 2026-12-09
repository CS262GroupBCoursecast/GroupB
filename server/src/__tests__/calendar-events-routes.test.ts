import express from 'express';
import request from 'supertest';
import { app } from '../app';
import { calendarRouter } from '../calendar/routes';
import { resetDb } from '../data/db';
import { MemoryStore } from '../data/memory-store';
import { SupabaseStore } from '../data/supabase-store';

/**
 * US-49 (#165): GET /calendar/events proposes the saved calendar's events
 * as tasks, and POST /calendar/events adds the ones the student kept. The
 * fetch is a fake and today is fixed: Wednesday 18 November 2026, in week 3
 * of the sample semester, so week 1 began on Monday 2 November.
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
  ...event('e4', 'Lab 2 is due', '20261119T045900Z', 'CS336'), // week 3; the sample's "Lab 2: Layout" has another title
  ...event('e5', 'Summer reading', '20260801T120000Z', 'CS262'), // before week 1
  'END:VCALENDAR',
  '',
].join('\r\n');

const store = new MemoryStore();
let students = 0;
let userId = '';

async function appWith(fetchBody = CALENDAR, status = 200, saveLink = true) {
  students += 1;
  userId = `student-${students}`;
  await store.loadSample(userId);
  await store.updateSemester(userId, { semesterStartDate: '2026-11-02' });
  if (saveLink) await store.saveCalendarLink(userId, LINK);
  const fetchFn = jest.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(fetchBody, { status }));
  const small = express();
  small.use(express.json());
  small.use((_req, res, next) => {
    res.locals.session = { user: { id: userId } }; // what app.ts's login check puts here
    next();
  });
  small.use('/calendar', calendarRouter(store, fetchFn as unknown as typeof fetch, () => ['moodle.calvin.edu'], () => TODAY));
  return { api: request.agent(small), fetchFn };
}

beforeEach(() => resetDb());

describe('GET /calendar/events', () => {
  it('proposes each event in the semester as a task, soonest first, with its week and course', async () => {
    const { api, fetchFn } = await appWith();
    const res = await api.get('/calendar/events');

    expect(res.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledWith(LINK, expect.objectContaining({ redirect: 'manual' }));
    expect(res.body.proposals).toEqual([
      { eventId: 'e3', title: 'Club social', dueWeek: 3, courseId: null, moodleCourse: null, alreadyInSemester: false },
      { eventId: 'e4', title: 'Lab 2', dueWeek: 3, courseId: 'cs336', moodleCourse: 'CS336', alreadyInSemester: false },
      { eventId: 'e1', title: 'Lab 9', dueWeek: 4, courseId: 'cs262', moodleCourse: 'CS262-A FA26', alreadyInSemester: false },
      { eventId: 'e2', title: 'Quiz 3', dueWeek: 5, courseId: 'math251', moodleCourse: 'MATH251-B FA26', alreadyInSemester: false },
    ]);
    expect(res.body.outsideSemester).toBe(1);
    expect(res.body.alreadyAdded).toBe(0);
  });

  it('marks an event the syllabus already added', async () => {
    // The sample has "Lab 2: Layout" in CS 336, week 4; an event with that exact title in week 4 matches.
    const cal = ['BEGIN:VCALENDAR', ...event('s1', 'Lab 2: Layout is due', '20261126T045900Z', 'CS336'), 'END:VCALENDAR'].join('\r\n');
    const { api } = await appWith(cal);
    const res = await api.get('/calendar/events');
    expect(res.body.proposals[0]).toMatchObject({ eventId: 's1', courseId: 'cs336', dueWeek: 4, alreadyInSemester: true });
  });

  it('says to save a link first when there is none (409), without fetching', async () => {
    const { api, fetchFn } = await appWith(CALENDAR, 200, false);
    const res = await api.get('/calendar/events');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Save your Moodle calendar link first.' });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('says in plain words when the saved link stops working', async () => {
    const { api } = await appWith('', 303);
    const res = await api.get('/calendar/events');
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ error: 'Moodle did not accept that link. Copy a new calendar link from Moodle.' });
  });

  it('says so when Moodle sends something that is not a calendar', async () => {
    const { api } = await appWith('<html>Log in</html>');
    expect((await api.get('/calendar/events')).status).toBe(422);
  });

  it('never sends the link back, even in an error', async () => {
    const { api } = await appWith('', 500);
    const res = await api.get('/calendar/events');
    expect(JSON.stringify(res.body)).not.toContain('secret-token');
  });

  it('proposes nothing for a calendar with no events', async () => {
    const { api } = await appWith('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n');
    const res = await api.get('/calendar/events');
    expect(res.body).toEqual({ proposals: [], enrichments: [], skipped: [], alreadyAdded: 0, outsideSemester: 0 });
  });

  // #253: once the student has set a start date, weeks count from it rather
  // than back from the shared current week.
  it('places events by the semester start date when the student has set one', async () => {
    const { api } = await appWith();
    await store.updateSemester(userId, { semesterStartDate: '2026-09-07' }); // week 1 = Mon 7 Sep
    const res = await api.get('/calendar/events');

    expect(res.body.proposals.map((p: { eventId: string; dueWeek: number }) => [p.eventId, p.dueWeek])).toEqual([
      ['e3', 11],
      ['e4', 11],
      ['e1', 12],
      ['e2', 13],
    ]);
    expect(res.body.outsideSemester).toBe(1);
  });

  it('puts a mid-December deadline in the week its start date gives it', async () => {
    const cal = ['BEGIN:VCALENDAR', ...event('stat', 'Final exam is due', '20261217T235900Z', 'STAT245'), 'END:VCALENDAR'].join('\r\n');
    const { api } = await appWith(cal);
    await store.updateSemester(userId, { semesterStartDate: '2026-09-07' });
    const res = await api.get('/calendar/events');

    expect(res.body.proposals[0]).toMatchObject({ eventId: 'stat', dueWeek: 15 });
  });
});

describe('POST /calendar/events', () => {
  const lab9 = { eventId: 'e1', courseId: 'cs262', title: 'Lab 9', dueWeek: 4 };
  const quiz3 = { eventId: 'e2', courseId: 'math251', title: 'Quiz 3', dueWeek: 5 };

  it('adds the kept events as tasks with no hours, and returns them with their ids', async () => {
    const { api } = await appWith();
    const res = await api.post('/calendar/events').send({ tasks: [lab9, quiz3] });

    expect(res.status).toBe(201);
    expect(res.body.tasks).toEqual([
      expect.objectContaining({ courseId: 'cs262', title: 'Lab 9', dueWeek: 4, estimatedHours: null, done: false }),
      expect.objectContaining({ courseId: 'math251', title: 'Quiz 3', dueWeek: 5, estimatedHours: null }),
    ]);
    const tasks = await store.listTasks(userId, {});
    expect(tasks.some((t) => t.title === 'Lab 9' && t.dueWeek === 4)).toBe(true);
  });

  it('reflows a Sunday night Detroit Moodle deadline and leaves other tasks alone', async () => {
    const ics = CALENDAR.replace('DTSTART:20261126T045900Z', 'DTSTART;TZID=America/Detroit:20261129T235900');
    const { api } = await appWith(ics);
    const created = await api.post('/calendar/events').send({ tasks: [lab9] });
    expect(created.status).toBe(201);
    const [imported] = created.body.tasks;
    const before = (await store.listTasks(userId, {})).filter(task => task.id !== imported.id);

    const saved = await store.updateSemester(userId, { semesterStartDate: '2026-11-09' });
    expect(saved.tasks.find(task => task.id === imported.id)?.dueWeek).toBe(3);
    expect(saved.tasks.filter(task => task.id !== imported.id)).toEqual(before);
    expect(await store.listCalendarImports(userId)).toEqual([
      { eventId: 'e1', taskId: imported.id, dueDate: '2026-11-29', dueWeek: 3 },
    ]);
    expect((await api.get('/calendar/changes')).body.changes).toEqual([]);
  });

  it.each([[20, 17], [12, 4]])('reflows within the saved %i-week semester', async (semesterWeeks, expectedWeek) => {
    const { api } = await appWith();
    const created = await api.post('/calendar/events').send({ tasks: [lab9] });
    expect(created.status).toBe(201);
    const [task] = created.body.tasks;

    const saved = await store.updateSemester(userId, { semesterStartDate: '2026-08-03', semesterWeeks });
    expect(saved.tasks.find(row => row.id === task.id)?.dueWeek).toBe(expectedWeek);
    expect((await store.listCalendarImports(userId))[0].dueWeek).toBe(expectedWeek);
  });

  it('saves a reviewed task without a due date when Moodle is unreachable', async () => {
    const { api, fetchFn } = await appWith();
    expect((await api.get('/calendar/events')).status).toBe(200);
    fetchFn.mockRejectedValueOnce(new Error('Moodle is offline'));

    const created = await api.post('/calendar/events').send({ tasks: [lab9] });
    expect(created.status).toBe(201);
    expect(created.body.tasks[0]).toMatchObject({ dueWeek: 4, title: 'Lab 9' });
    expect(await store.listCalendarImports(userId)).toEqual([
      { eventId: 'e1', taskId: created.body.tasks[0].id, dueWeek: 4 },
    ]);
  });

  it('keeps hours the student typed', async () => {
    const { api } = await appWith();
    const res = await api.post('/calendar/events').send({ tasks: [{ ...lab9, estimatedHours: 3 }] });
    expect(res.body.tasks[0].estimatedHours).toBe(3);
  });

  it('records which event each task came from, with its week', async () => {
    const { api } = await appWith();
    const res = await api.post('/calendar/events').send({ tasks: [lab9] });
    await expect(store.listCalendarImports(userId)).resolves.toEqual([
      { eventId: 'e1', taskId: res.body.tasks[0].id, dueWeek: 4, dueDate: '2026-11-26' },
    ]);
  });

  it('does not offer an added event again', async () => {
    const { api } = await appWith();
    await api.post('/calendar/events').send({ tasks: [lab9] });
    const res = await api.get('/calendar/events');
    expect(res.body.proposals.map((p: { eventId: string }) => p.eventId)).not.toContain('e1');
    expect(res.body.alreadyAdded).toBe(1);
  });

  it('refuses an event added before (409), and adds nothing', async () => {
    const { api } = await appWith();
    await api.post('/calendar/events').send({ tasks: [lab9] });
    const before = (await store.listTasks(userId, {})).length;
    const res = await api.post('/calendar/events').send({ tasks: [quiz3, lab9] });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Task 2: that calendar event was already added' });
    expect((await store.listTasks(userId, {})).length).toBe(before);
  });

  it('refuses the same event twice in one request', async () => {
    const { api } = await appWith();
    const res = await api.post('/calendar/events').send({ tasks: [lab9, lab9] });
    expect(res.status).toBe(409);
  });

  it.each([
    ['no list', {}, 'Send a list of tasks, enrichments, or both'],
    ['an empty list', { tasks: [] }, 'Add at least one task or description'],
    ['no event id', { tasks: [{ ...lab9, eventId: '' }] }, 'Task 1: eventId must name the calendar event'],
    ['a course that is not theirs', { tasks: [{ ...lab9, courseId: 'nope' }] }, 'Task 1: courseId must be one of your courses'],
    ['an unplaced event (no course)', { tasks: [{ ...lab9, courseId: null }] }, 'Task 1: courseId must be one of your courses'],
    ['a blank title', { tasks: [{ ...lab9, title: '  ' }] }, 'Task 1: title must name the assignment'],
    ['week 16', { tasks: [{ ...lab9, dueWeek: 16 }] }, 'Task 1: dueWeek must be a whole number from 1 to 15'],
    ['hours of 0', { tasks: [{ ...lab9, estimatedHours: 0 }] }, 'Task 1: estimatedHours must be more than 0 and up to 100, or null'],
  ])('refuses %s with a 400, and adds nothing', async (_case, body, error) => {
    const { api } = await appWith();
    const before = (await store.listTasks(userId, {})).length;
    const res = await api.post('/calendar/events').send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
    expect((await store.listTasks(userId, {})).length).toBe(before);
    await expect(store.listCalendarImports(userId)).resolves.toEqual([]);
  });

  it('adds nothing when one task of several is bad', async () => {
    const { api } = await appWith();
    const before = (await store.listTasks(userId, {})).length;
    const res = await api.post('/calendar/events').send({ tasks: [lab9, { ...quiz3, dueWeek: 0 }] });
    expect(res.status).toBe(400);
    expect((await store.listTasks(userId, {})).length).toBe(before);
  });
});

// #248 option c: an event that describes an assignment the student already has
// becomes an enrichment, and accepting it copies the description onto that task.
describe('descriptions from the calendar (#248)', () => {
  // The sample has "Lab 2: Layout" in CS 336, week 4 (id 336-2). An event with
  // that exact title in week 4, carrying a description, matches it.
  const described = (description: string) =>
    [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:d1',
      'SUMMARY:Lab 2: Layout is due',
      'DTSTART:20261126T045900Z',
      'CATEGORIES:CS336',
      `DESCRIPTION:${description}`,
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');

  it('offers a matching event with a description as an enrichment, not a new task', async () => {
    const { api } = await appWith(described('Build a responsive page layout.'));
    const res = await api.get('/calendar/events');
    expect(res.body.proposals).toEqual([]);
    expect(res.body.enrichments).toEqual([
      { eventId: 'd1', taskId: '336-2', description: 'Build a responsive page layout.' },
    ]);
  });

  it('offers nothing for a matching event with no description', async () => {
    const { api } = await appWith(described(''));
    const res = await api.get('/calendar/events');
    expect(res.body.enrichments).toEqual([]);
    // With no description to offer, it is the ordinary duplicate warning (#165).
    expect(res.body.proposals).toEqual([
      { eventId: 'd1', title: 'Lab 2: Layout', dueWeek: 4, courseId: 'cs336', moodleCourse: 'CS336', alreadyInSemester: true },
    ]);
  });

  it('accepting an enrichment copies the description onto the task and records it', async () => {
    const { api } = await appWith(described('Build a responsive page layout.'));
    const res = await api.post('/calendar/events').send({ enrichments: [{ eventId: 'd1', taskId: '336-2' }] });
    expect(res.status).toBe(201);
    const task = await store.getTask(userId, '336-2');
    expect(task?.description).toBe('Build a responsive page layout.');
    await expect(store.listCalendarEnrichments(userId)).resolves.toEqual([{ eventId: 'd1', taskId: '336-2' }]);
  });

  it('does not offer an enriched event again', async () => {
    const { api } = await appWith(described('Build a responsive page layout.'));
    await api.post('/calendar/events').send({ enrichments: [{ eventId: 'd1', taskId: '336-2' }] });
    const res = await api.get('/calendar/events');
    expect(res.body.enrichments).toEqual([]);
  });

  // #310: Moodle never overwrites what the student wrote.
  it('offers no Moodle description for a task the student described themselves', async () => {
    const { api } = await appWith(described('Build a responsive page layout.'));
    await store.updateTask(userId, '336-2', { description: 'My own notes.' });
    const res = await api.get('/calendar/events');
    expect(res.body.enrichments).toEqual([]);
    expect(res.body.proposals).toEqual([]);
    expect((await store.getTask(userId, '336-2'))?.description).toBe('My own notes.');
  });

  it('keeps a Moodle description the student changed, and does not offer it again', async () => {
    const { api } = await appWith(described('Build a responsive page layout.'));
    await api.post('/calendar/events').send({ enrichments: [{ eventId: 'd1', taskId: '336-2' }] });
    await store.updateTask(userId, '336-2', { description: 'Only the header part.' });
    const res = await api.get('/calendar/events');
    expect(res.body.enrichments).toEqual([]);
    expect((await store.getTask(userId, '336-2'))?.description).toBe('Only the header part.');
  });

  it('does not offer a Moodle description again after the student cleared it', async () => {
    const { api } = await appWith(described('Build a responsive page layout.'));
    await api.post('/calendar/events').send({ enrichments: [{ eventId: 'd1', taskId: '336-2' }] });
    await store.updateTask(userId, '336-2', { description: null });
    const res = await api.get('/calendar/events');
    expect(res.body.enrichments).toEqual([]);
    expect((await store.getTask(userId, '336-2'))?.description).toBeUndefined();
  });

  it('refuses an enrichment that names a task that is not the student’s (400)', async () => {
    const { api } = await appWith(described('x'));
    const res = await api.post('/calendar/events').send({ enrichments: [{ eventId: 'd1', taskId: 'nope' }] });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Description 1: taskId must be one of your tasks' });
  });

  it('takes tasks and enrichments together', async () => {
    const { api } = await appWith(described('Build a responsive page layout.'));
    const res = await api
      .post('/calendar/events')
      .send({ tasks: [{ eventId: 'e1', courseId: 'cs262', title: 'Lab 9', dueWeek: 4 }], enrichments: [{ eventId: 'd1', taskId: '336-2' }] });
    expect(res.status).toBe(201);
    expect(res.body.tasks).toHaveLength(1);
    expect((await store.getTask(userId, '336-2'))?.description).toBe('Build a responsive page layout.');
  });
});

describe('the calendar routes in the real app', () => {
  it('need a signed-in student', async () => {
    expect((await request(app).get('/calendar/events')).status).toBe(401);
    expect((await request(app).post('/calendar/events').send({ tasks: [] })).status).toBe(401);
  });
});

describe('the stores keep the imports', () => {
  it('the in-memory store records, replaces by event, and keeps students apart', async () => {
    const memory = new MemoryStore();
    await memory.recordCalendarImports('sam', [{ eventId: 'e1', taskId: 't1', dueWeek: 4 }]);
    await memory.recordCalendarImports('sam', [{ eventId: 'e1', taskId: 't1', dueWeek: 6 }]);
    await expect(memory.listCalendarImports('sam')).resolves.toEqual([{ eventId: 'e1', taskId: 't1', dueWeek: 6 }]);
    await expect(memory.listCalendarImports('alex')).resolves.toEqual([]);
  });

  describe('the Supabase store', () => {
    let calls: { url: URL; method: string; body: unknown }[];
    beforeEach(() => {
      calls = [];
      jest.spyOn(global, 'fetch').mockImplementation(async (input, options) => {
        const url = new URL(String(input));
        const method = options?.method ?? 'GET';
        calls.push({ url, method, body: options?.body ? JSON.parse(String(options.body)) : null });
        const rows = [{ event_uid: 'e1', task_id: 't1', due_week: 4 }];
        return new Response(JSON.stringify(method === 'GET' ? rows : []), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
    });
    afterEach(() => jest.restoreAllMocks());
    const supabase = () => new SupabaseStore('https://example.supabase.co', 'fake-test-key');

    it("reads only that student's imports", async () => {
      await expect(supabase().listCalendarImports('alice')).resolves.toEqual([{ eventId: 'e1', taskId: 't1', dueWeek: 4 }]);
      expect(calls[0].url.pathname).toMatch(/calendar_imports$/);
      expect(calls[0].url.searchParams.get('user_id')).toBe('eq.alice');
    });

    it('upserts on the student and event', async () => {
      await supabase().recordCalendarImports('alice', [{ eventId: 'e1', taskId: 't1', dueWeek: 4 }]);
      const write = calls.find((c) => c.method === 'POST')!;
      expect(write.url.searchParams.get('on_conflict')).toBe('user_id,event_uid');
      expect(write.body).toEqual([{ user_id: 'alice', event_uid: 'e1', task_id: 't1', due_week: 4, due_date: null }]);
    });

    it('sends nothing when there is nothing to record', async () => {
      await supabase().recordCalendarImports('alice', []);
      expect(calls).toHaveLength(0);
    });
  });
});
