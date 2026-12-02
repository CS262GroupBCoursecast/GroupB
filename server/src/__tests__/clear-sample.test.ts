import { resetDb } from '../data/db';
import { signedIn, withSample, type Api } from '../testing/session';

// #262: a student who tried the sample semester can take it back out.

let a: Api;
let b: Api;
beforeAll(async () => {
  a = await signedIn();
  b = await signedIn();
});
beforeEach(() => resetDb());

test('clearing the sample leaves an empty semester that can load the sample again', async () => {
  await withSample(a);
  const response = await a.post('/semester/sample/clear');
  expect(response.status).toBe(200);
  expect(response.body).toMatchObject({ courses: [], tasks: [] });
  expect((await a.get('/semester')).body).toMatchObject({ courses: [], tasks: [] });
  expect((await a.post('/semester/sample')).status).toBe(201);
});

test('the weekly hours the student set are kept', async () => {
  await withSample(a);
  await a.patch('/semester').send({ weeklyCapacity: 22 });
  expect((await a.post('/semester/sample/clear')).body.weeklyCapacity).toBe(22);
});

test('work the student added to a sample course stays, with the course', async () => {
  await withSample(a);
  const added = await a.post('/tasks').send({ tasks: [{ courseId: 'cs262', title: 'My own essay', dueWeek: 7, estimatedHours: 2 }] });
  expect(added.status).toBe(201);

  const semester = (await a.post('/semester/sample/clear')).body;
  expect(semester.courses.map((c: { id: string }) => c.id)).toEqual(['cs262']);
  expect(semester.tasks.map((t: { title: string }) => t.title)).toEqual(['My own essay']);
});

test('409 when there is no sample to clear, and nothing changes', async () => {
  expect((await a.post('/semester/sample/clear')).status).toBe(409);
  await withSample(a);
  await a.post('/semester/sample/clear');
  expect((await a.post('/semester/sample/clear')).status).toBe(409);
});

test("clearing one student's sample leaves another student's sample alone", async () => {
  await withSample(a);
  await withSample(b);
  await a.post('/semester/sample/clear');
  expect((await b.get('/semester')).body.tasks).toHaveLength(36);
});
