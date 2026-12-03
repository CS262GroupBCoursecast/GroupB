import request from 'supertest';
import { app } from '../app';
import { resetDb } from '../data/db';
import { MemoryStore } from '../data/memory-store';
import { SupabaseStore } from '../data/supabase-store';
import { signedIn, withSample } from '../testing/session';

/**
 * Removing a course from a student's semester (TJ's bug list, and the
 * usability test of 30 Nov 2026: "allow people to delete a course").
 *
 * The course stays in the shared catalog for everyone else. Only this
 * student's enrollment goes, with their work for it: its tasks, their
 * check-in answer, and the record of Moodle events that became those tasks
 * (so the events can be brought in again if they join the course again).
 */

beforeEach(() => resetDb());

describe('POST /courses/:id/leave', () => {
  it("removes the course and that student's work for it, and names the tasks removed", async () => {
    const api = await signedIn();
    await withSample(api);
    const before = (await api.get('/semester')).body;
    const cs262Tasks = before.tasks.filter((t: { courseId: string }) => t.courseId === 'cs262').map((t: { id: string }) => t.id);

    const res = await api.post('/courses/cs262/leave');
    expect(res.status).toBe(200);
    expect(res.body.removedTaskIds.sort()).toEqual(cs262Tasks.sort());

    const after = (await api.get('/semester')).body;
    expect(after.courses.map((c: { id: string }) => c.id)).not.toContain('cs262');
    expect(after.tasks.some((t: { courseId: string }) => t.courseId === 'cs262')).toBe(false);
    // Everything else is untouched.
    expect(after.courses).toHaveLength(before.courses.length - 1);
    expect(after.tasks).toHaveLength(before.tasks.length - cs262Tasks.length);
  });

  it('leaves the course in the catalog, so it can be joined again', async () => {
    const api = await signedIn();
    await withSample(api);
    await api.post('/courses/cs262/leave');
    const found = (await api.get('/catalog?q=' + encodeURIComponent('CS 262'))).body;
    expect(found.find((c: { id: string }) => c.id === 'cs262')).toMatchObject({ enrolled: false });
    expect((await api.post('/courses/cs262/enroll')).status).toBe(200);
  });

  it("does not touch another student's enrollment or work in the same course", async () => {
    const sam = await signedIn();
    const alex = await signedIn();
    await withSample(sam);
    await withSample(alex);
    await sam.post('/courses/cs262/leave');
    const alexSemester = (await alex.get('/semester')).body;
    expect(alexSemester.courses.map((c: { id: string }) => c.id)).toContain('cs262');
    expect(alexSemester.tasks.some((t: { courseId: string }) => t.courseId === 'cs262')).toBe(true);
  });

  it('is a 404 for a course the student does not take, and changes nothing', async () => {
    const api = await signedIn();
    await withSample(api);
    const before = (await api.get('/semester')).body;
    expect((await api.post('/courses/nope/leave')).status).toBe(404);
    await api.post('/courses/cs262/leave');
    expect((await api.post('/courses/cs262/leave')).status).toBe(404); // already left
    const after = (await api.get('/semester')).body;
    expect(after.courses).toHaveLength(before.courses.length - 1);
  });

  it('needs a signed-in student', async () => {
    expect((await request(app).post('/courses/cs262/leave')).status).toBe(401);
  });
});

describe('the in-memory store', () => {
  it("forgets the student's check-in and the Moodle imports of the removed tasks, and nothing else", async () => {
    const memory = new MemoryStore();
    await memory.loadSample('sam');
    await memory.saveCheckin('sam', 'cs262', 'on-schedule');
    await memory.saveCheckin('sam', 'cs336', 'on-schedule');
    await memory.recordCalendarImports('sam', [
      { eventId: 'e1', taskId: '262-2', dueWeek: 3 },
      { eventId: 'e2', taskId: '336-1', dueWeek: 2 },
    ]);

    const removed = await memory.leaveCourse('sam', 'cs262');
    expect(removed).toContain('262-2');
    await expect(memory.getCheckin('sam', 'cs262')).resolves.toBeNull();
    await expect(memory.getCheckin('sam', 'cs336')).resolves.not.toBeNull();
    await expect(memory.listCalendarImports('sam')).resolves.toEqual([{ eventId: 'e2', taskId: '336-1', dueWeek: 2 }]);
  });

  it('returns null for a course the student does not take', async () => {
    const memory = new MemoryStore();
    await memory.loadSample('sam');
    await expect(memory.leaveCourse('sam', 'nope')).resolves.toBeNull();
    await expect(memory.leaveCourse('alex', 'cs262')).resolves.toBeNull();
  });
});

describe('the Supabase store', () => {
  let calls: { url: URL; method: string }[];
  let respond: (url: URL, method: string) => unknown;
  beforeEach(() => {
    calls = [];
    respond = (url) => (url.pathname.endsWith('/enrollments') ? [{ course_id: 'cs262' }] : [{ id: '262-1' }, { id: '262-2' }]);
    jest.spyOn(global, 'fetch').mockImplementation(async (input, options) => {
      const url = new URL(String(input));
      const method = options?.method ?? 'GET';
      calls.push({ url, method });
      return new Response(JSON.stringify(respond(url, method)), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
  });
  afterEach(() => jest.restoreAllMocks());
  const supabase = () => new SupabaseStore('https://example.supabase.co', 'fake-test-key');

  it("only ever touches this student's rows, and removes the enrollment last", async () => {
    const removed = await supabase().leaveCourse('alice', 'cs262');
    expect(removed).toEqual(['262-1', '262-2']);
    for (const call of calls) expect(call.url.searchParams.get('user_id')).toBe('eq.alice');
    const deletes = calls.filter((c) => c.method === 'DELETE').map((c) => c.url.pathname.split('/').pop());
    expect(deletes).toEqual(['calendar_imports', 'calendar_enrichments', 'tasks', 'course_checkins', 'enrollments']);
    const importsCall = calls.find((c) => c.method === 'DELETE' && c.url.pathname.endsWith('/calendar_imports'));
    expect(importsCall?.url.searchParams.get('task_id')).toBe('in.(262-1,262-2)');
  });

  it('changes nothing when the student does not take the course', async () => {
    respond = () => [];
    await expect(supabase().leaveCourse('alice', 'cs262')).resolves.toBeNull();
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(0);
  });
});
