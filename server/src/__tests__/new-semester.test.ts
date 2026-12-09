import request from 'supertest';
import { app } from '../app';
import { db, details, resetDb } from '../data/db';
import { MemoryStore } from '../data/memory-store';
import { DatabaseError } from '../data/database-error';
import { signedIn, withSample, type Api } from '../testing/session';

let a: Api, b: Api;
beforeAll(async () => { a = await signedIn(); b = await signedIn(); });
beforeEach(() => resetDb());
afterEach(() => jest.restoreAllMocks());

async function populate(api: Api) {
  await withSample(api);
  const id = (await api.get('/api/auth/get-session')).body.user.id as string;
  await api.patch('/semester').send({ weeklyCapacity: 23, semesterWeeks: 12, semesterStartDate: '2026-09-01' });
  const store = new MemoryStore();
  await store.setWeekHours(id, 4, 6);
  await store.saveCheckin(id, 'cs262', 'on-schedule');
  await store.saveCalendarLink(id, 'https://moodle.calvin.edu/calendar/export_execute.php?token=test');
  await store.recordCalendarImports(id, [{ eventId: 'import', taskId: '262-2', dueWeek: 4 }]);
  await store.recordCalendarEnrichments(id, [{ eventId: 'enriched', taskId: '262-2' }]);
  await store.recordCalendarSkips(id, ['skipped']);
  return id;
}

test('clears every semester-owned record but retains the account, catalog, weekly hours and Moodle link', async () => {
  const id = await populate(a);
  const catalog = structuredClone(db.courses);
  const link = details.calendarLinks[id];
  const result = await a.post('/semester/new').send({ confirm: true });
  expect(result.status).toBe(200);
  expect(result.body).toMatchObject({ courses: [], tasks: [], weekHours: [], semesterStartDate: null, weeklyCapacity: 23, semesterWeeks: 12 });
  for (const collection of [details.checkins, details.weekHours, details.calendarImports, details.calendarEnrichments, details.calendarSkips]) {
    expect(collection[id]).toBeUndefined();
  }
  expect(db.semesterStartDates.has(id)).toBe(false);
  expect(details.calendarLinks[id]).toEqual(link);
  expect(db.courses).toEqual(catalog);
  expect((await a.get('/api/auth/get-session')).body.user.id).toBe(id);
  expect((await a.get('/semester')).body).toEqual(result.body);
  // The account can enroll again without creating another catalog record.
  expect((await a.post('/semester/sample')).status).toBe(201);
});

test('another student with the same task/event IDs keeps all data; a supplied userId cannot choose the target', async () => {
  await populate(a);
  const otherId = await populate(b);
  const before = (await b.get('/semester')).body;
  const otherDetails = [details.checkins, details.weekHours, details.calendarImports, details.calendarEnrichments, details.calendarSkips].map(c => structuredClone(c[otherId]));
  expect((await a.post('/semester/new').send({ confirm: true, userId: otherId })).status).toBe(200);
  expect((await b.get('/semester')).body).toEqual(before);
  expect([details.checkins, details.weekHours, details.calendarImports, details.calendarEnrichments, details.calendarSkips].map(c => c[otherId])).toEqual(otherDetails);
});

test.each([{}, { confirm: false }, { confirm: 'true' }])('requires explicit confirmation: %j', async body => {
  await populate(a);
  const before = (await a.get('/semester')).body;
  expect((await a.post('/semester/new').send(body)).status).toBe(400);
  expect((await a.get('/semester')).body).toEqual(before);
});

test('requires authentication', async () => {
  expect((await request(app).post('/semester/new').send({ confirm: true })).status).toBe(401);
});

test('an empty semester and a repeated reset are safe', async () => {
  const first = await a.post('/semester/new').send({ confirm: true });
  expect(first.status).toBe(200);
  expect((await a.post('/semester/new').send({ confirm: true })).body).toEqual(first.body);
});

test('a rejected reset is an error and leaves the current semester intact', async () => {
  await populate(a);
  const before = (await a.get('/semester')).body;
  jest.spyOn(MemoryStore.prototype, 'startNewSemester').mockRejectedValueOnce(new DatabaseError('Reset refused'));
  expect((await a.post('/semester/new').send({ confirm: true })).status).toBe(503);
  expect((await a.get('/semester')).body).toEqual(before);
});
