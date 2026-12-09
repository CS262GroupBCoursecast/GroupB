import { courseInput, MAX_COURSE_CODE, MAX_COURSE_NAME } from './data/course-catalog';
import express from 'express';
import { toNodeHandler, fromNodeHeaders } from 'better-auth/node';
import { auth, CLIENT_ORIGIN } from './auth';
import { createStore } from './data/create-store';
import { clearSample } from './data/clear-sample';
import { syllabusRouter } from './syllabus/routes';
import { createModelClient } from './ai/model';
import { aiRouter } from './ai/routes';
import { DatabaseError } from './data/database-error';
import { isValidHours, isValidSemesterWeeks, isWeekIn, MAX_DESCRIPTION_LENGTH, MAX_SEMESTER_WEEKS, MAX_WEEKLY_CAPACITY, MIN_SEMESTER_WEEKS } from './rules';
import { isIsoDate } from './weeks';
import type { Semester, WeekHours } from './types';
import { checkinRouter } from './ai/checkin-routes';
import { reminderRouter } from './ai/reminder-routes';
import { calendarDueDates, calendarRouter, loadCalendar } from './calendar/routes';

export const app = express();
const store = createStore();

/** The model (#145), or null with no AI_* settings. Shared by every AI route. */
const model = createModelClient();

/** Authentication has already checked this session before any student route runs. */
function studentId(res: express.Response): string {
  return res.locals.session.user.id;
}


/**
 * CORS. A browser (the Expo Web version of the client) refuses to let a page
 * read a response from a different address unless the server allows it. A
 * phone does not check. With login the browser sends the session cookie, and
 * then "*" is not allowed: the server has to name Expo Web's address and say
 * that cookies are fine (Allow-Credentials).
 * The browser also sends an OPTIONS "preflight" before a PATCH, or before a
 * POST of a PDF or JSON, so answer that. It needs no session.
 */
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', CLIENT_ORIGIN);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

// Sign up, sign in, sign out, get-session: Better Auth's own routes (see
// auth.ts). Above express.json(), because Better Auth reads the body itself.
app.all('/api/auth/*splat', toNodeHandler(auth));

/**
 * Every route below needs a signed-in student. Without a valid session
 * cookie the answer is 401, and the phone shows the login screen. The session
 * goes on res.locals for routes that later keep each student's own data.
 */
app.use(async (req, res, next) => {
  const { headers, response: session } = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers), returnHeaders: true,
  });
  for (const cookie of headers.getSetCookie()) res.append('Set-Cookie', cookie);
  if (!session) {
    res.status(401).json({ error: 'Sign in first' });
    return;
  }
  res.locals.session = session;
  next();
});

app.use(express.json()); // Parse bodies only after checking the session

// POST /syllabus/text: a syllabus PDF in, its text out. See syllabus/routes.ts.
app.use('/syllabus', syllabusRouter);

// GET /ai/status and POST /ai/syllabus: a model reads a syllabus (issue #145).
// With no AI_* settings there is no model, and the phone keeps its scanner.
app.use('/ai', aiRouter(model));
app.use('/checkin', checkinRouter(store, model));
// POST /reminders: one reminder within code's limits (#156). See ai/reminder-routes.ts.
app.use('/reminders', reminderRouter(store, model));
// GET and POST /calendar/link: a student's Moodle calendar link (#164). See calendar/routes.ts.
app.use('/calendar', calendarRouter(store));



/**
 * The semester as every /semester route returns it: with the weeks whose
 * hours the student set on their own (#148), so the phone never has to ask
 * twice.
 */
async function withWeekHours(userId: string, semester: Semester): Promise<Semester & { weekHours: WeekHours[] }> {
  return { ...semester, weekHours: await store.listWeekHours(userId) };
}

/**
 * GET /semester
 * Returns the whole semester: label, current week, weekly capacity,
 * the weeks with their own hours (#148), courses and tasks.
 */
app.get('/semester', async (_req, res) => {
  const userId = studentId(res);
  res.json(await withWeekHours(userId, await store.getSemester(userId)));
});

// #305: a destructive, explicitly confirmed reset of the signed-in student's semester.
// The store clears all semester-owned records atomically, preserving account/settings/catalog/link.
app.post('/semester/new', async (req, res) => {
  if (req.body?.confirm !== true) {
    res.status(400).json({ error: 'Confirm that you want to clear your current semester' });
    return;
  }
  const userId = studentId(res);
  await store.startNewSemester(userId);
  res.json(await withWeekHours(userId, await store.getSemester(userId)));
});

// A sample is an explicit first step, not a shared semester for every login.
app.post('/semester/sample', async (_req, res) => {
  const userId = studentId(res);
  const semester = await store.loadSample(userId);
  if (!semester) {
    res.status(409).json({ error: 'Your semester already has courses or tasks' });
    return;
  }
  res.status(201).json(await withWeekHours(userId, semester));
});

/**
 * POST /semester/sample/clear (#262)
 * Takes the sample back out (see clear-sample.ts) and returns the semester
 * left, or 409 when there is no sample to clear. POST, not DELETE, because
 * CORS allows only GET, POST, PATCH and OPTIONS.
 */
app.post('/semester/sample/clear', async (_req, res) => {
  const userId = studentId(res);
  if (!(await clearSample(store, userId))) {
    res.status(409).json({ error: 'There is no sample semester to clear' });
    return;
  }
  res.json(await withWeekHours(userId, await store.getSemester(userId)));
});

/**
 * PATCH /semester (US-32, #259, #320)
 * Body: { weeklyCapacity?: a whole number of hours from 1 to 80,
 *         semesterStartDate?: a YYYY-MM-DD date, or null to clear it,
 *         semesterWeeks?: a whole number of weeks from 1 to 30 }.
 * Saves the hours the student has each week, the day their semester began
 * and/or how many weeks it has, and returns the whole semester with them.
 * 400 when no field is sent, or when a field is not in its range. A shorter
 * semester keeps the assignments due after its new end.
 */
app.patch('/semester', async (req, res) => {
  const { weeklyCapacity, semesterStartDate, semesterWeeks } = req.body ?? {};

  if (weeklyCapacity === undefined && semesterStartDate === undefined && semesterWeeks === undefined) {
    res.status(400).json({ error: 'Send weeklyCapacity, semesterStartDate or semesterWeeks' });
    return;
  }

  if (semesterWeeks !== undefined && !isValidSemesterWeeks(semesterWeeks)) {
    res.status(400).json({
      error: `semesterWeeks must be a whole number of weeks from ${MIN_SEMESTER_WEEKS} to ${MAX_SEMESTER_WEEKS}`,
    });
    return;
  }

  if (
    weeklyCapacity !== undefined &&
    (typeof weeklyCapacity !== 'number' ||
      !Number.isInteger(weeklyCapacity) ||
      weeklyCapacity < 1 ||
      weeklyCapacity > MAX_WEEKLY_CAPACITY)
  ) {
    res.status(400).json({
      error: `weeklyCapacity must be a whole number of hours from 1 to ${MAX_WEEKLY_CAPACITY}`,
    });
    return;
  }

  if (semesterStartDate !== undefined && semesterStartDate !== null && !isIsoDate(semesterStartDate)) {
    res.status(400).json({ error: 'semesterStartDate must be a real date, as YYYY-MM-DD, or null' });
    return;
  }

  const userId = studentId(res);
  if (typeof semesterStartDate === 'string') {
    const undated = (await store.listCalendarImports(userId)).filter((row) => !row.dueDate);
    if (undated.length > 0) {
      const calendar = await loadCalendar(store, userId);
      if (calendar.ok) {
        const dates = calendarDueDates(calendar.events);
        await store.recordCalendarImports(userId, undated.flatMap((row) => {
          const dueDate = dates.get(row.eventId);
          return dueDate ? [{ ...row, dueDate }] : [];
        }));
      }
    }
  }
  const semester = await store.updateSemester(userId, { weeklyCapacity, semesterStartDate, semesterWeeks });
  res.json(await withWeekHours(userId, semester));
});

/**
 * PATCH /semester/weeks/:week (#148)
 * Body: { hours: a whole number from 1 to 80, or null }.
 * Gives one week its own hours, replacing the weekly number that week, or
 * clears them with null so the weekly number applies again. Returns every
 * week that has its own hours, in order. 400 for a week outside the
 * student's semester (#320) or hours outside the weekly limits (US-32).
 */
app.patch('/semester/weeks/:week', async (req, res) => {
  const week = Number(req.params.week);
  const weeks = await store.getSemesterWeeks(studentId(res));
  if (!/^\d+$/.test(req.params.week) || !isWeekIn(week, weeks)) {
    res.status(400).json({ error: `week must be a whole number from 1 to ${weeks}` });
    return;
  }

  const { hours } = req.body ?? {};
  if (
    hours !== null &&
    (typeof hours !== 'number' || !Number.isInteger(hours) || hours < 1 || hours > MAX_WEEKLY_CAPACITY)
  ) {
    res.status(400).json({
      error: `hours must be a whole number of hours from 1 to ${MAX_WEEKLY_CAPACITY}, or null`,
    });
    return;
  }

  res.json(await store.setWeekHours(studentId(res), week, hours));
});

// Suggestions are explicit choices; finding a course never joins it automatically.
app.get('/catalog', async (req, res) => {
  const query = req.query.q;
  if (typeof query !== 'string' || !query.trim() || query.includes('\0')) {
    res.status(400).json({ error: 'q must be a non-empty course code or name' });
    return;
  }
  res.json(await store.searchCatalog(studentId(res), query.trim()));
});

app.post('/courses/:id/enroll', async (req, res) => {
  const course = await store.enroll(studentId(res), req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }
  res.json(course);
});

/**
 * POST /courses/:id/leave
 * Takes the course out of the student's semester, with their work for it.
 * The course stays in the catalog. 404 when they do not take it. POST, not
 * DELETE, because CORS allows only GET, POST, PATCH and OPTIONS.
 */
app.post('/courses/:id/leave', async (req, res) => {
  const removedTaskIds = await store.leaveCourse(studentId(res), req.params.id);
  if (removedTaskIds === null) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }
  res.json({ removedTaskIds });
});

app.post('/courses', async (req, res) => {
  const input = courseInput(req.body);
  if (!input) {
    res.status(400).json({ error: `code and name must be non-empty text, at most ${MAX_COURSE_CODE} and ${MAX_COURSE_NAME} characters respectively` });
    return;
  }
  const result = await store.createCourse(studentId(res), input);
  if (!result.created) {
    res.status(409).json({ error: 'A course with this code already exists. Choose it to join.', course: result.course });
    return;
  }
  res.status(201).json(result.course);
});

app.get('/courses', async (_req, res) => {
  const courses = await store.listCourses(studentId(res));
  res.json(courses);
});

/**
 * GET /courses/:id
 * Returns one course, or 404 if the id is unknown.
 */
app.get('/courses/:id', async (req, res) => {
  const course = await store.getCourse(studentId(res), req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Course not found' });
    return; // stop here, or Express tries to send a second response
  }
  res.json(course);
});

/**
 * GET /tasks/:id
 * Returns one task, or 404 if the id is unknown.
 */
app.get('/tasks/:id', async (req, res) => {
  const task = await store.getTask(studentId(res), req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  res.json(task);
});

/**
 * GET /tasks
 * Returns all tasks, narrowed by any filters given:
 * ?courseId=cs262, ?week=7 (due week), ?done=true|false.
 * Returns 400 if week or done isn't a valid value.
 */
app.get('/tasks', async (req, res) => {
  const { courseId, week, done } = req.query;

  let weekNumber: number | undefined;
  let doneValue: boolean | undefined;

  // Accept only whole-number week values from 1 through the longest
  // semester (#320): a task can be due after a shortened semester's end.
  if (week !== undefined) {
    if (typeof week !== 'string' || !/^[0-9]+$/.test(week)) {
      res.status(400).json({ error: `week must be a whole number from 1 to ${MAX_SEMESTER_WEEKS}` });
      return;
    }

    const parsedWeek = Number(week);
    if (!isWeekIn(parsedWeek, MAX_SEMESTER_WEEKS)) {
      res.status(400).json({ error: `week must be a whole number from 1 to ${MAX_SEMESTER_WEEKS}` });
      return;
    }

    weekNumber = parsedWeek;
  }

  if (done !== undefined) {
    if (done !== 'true' && done !== 'false') {
      res.status(400).json({ error: 'done must be true or false' });
      return;
    }
    doneValue = done === 'true';
  }

  const tasks = await store.listTasks(studentId(res), {
    courseId: typeof courseId === 'string' ? courseId : undefined,
    week: weekNumber,
    done: doneValue,
  });

  res.json(tasks);
});

/**
 * PATCH /tasks/:id
 * Body: { done?: boolean, estimatedHours?: number (more than 0, up to 100) | null,
 *         dueWeek?: whole number from 1 to the student's semester weeks (#320),
 *         description?: text of at most 10000 characters | null }.
 * The due week can be corrected on the task's details (US-44), and the
 * description added, changed or cleared (#310): it is trimmed, and blank
 * text or null clears it.
 * Any other field, such as title, is ignored.
 * Returns the updated task, 400 if a field is invalid or none is sent (TP-28),
 * 404 if the id is unknown.
 */
app.patch('/tasks/:id', async (req, res) => {
  const task = await store.getTask(studentId(res), req.params.id);
  if (!task) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const { done, estimatedHours, dueWeek, description } = req.body ?? {};

  // A body with none of the fields would change nothing (TP-28).
  if ([done, estimatedHours, dueWeek, description].every((field) => field === undefined)) {
    res.status(400).json({ error: 'Nothing to update: send done, estimatedHours, dueWeek or description' });
    return;
  }

  // Check every field before changing anything, so a bad request
  // never leaves a task half-updated.
  if (done !== undefined && typeof done !== 'boolean') {
    res.status(400).json({ error: 'done must be true or false' });
    return;
  }
  if (
    estimatedHours !== undefined &&
    estimatedHours !== null &&
    !isValidHours(estimatedHours)
  ) {
    res.status(400).json({ error: 'estimatedHours must be a number more than 0 and up to 100, or null' });
    return;
  }
  if (dueWeek !== undefined) {
    const weeks = await store.getSemesterWeeks(studentId(res));
    if (!isWeekIn(dueWeek, weeks)) {
      res.status(400).json({ error: `dueWeek must be a whole number from 1 to ${weeks}` });
      return;
    }
  }
  if (
    description !== undefined &&
    description !== null &&
    (typeof description !== 'string' || description.trim().length > MAX_DESCRIPTION_LENGTH)
  ) {
    res.status(400).json({ error: `description must be text of at most ${MAX_DESCRIPTION_LENGTH} characters, or null` });
    return;
  }

  const updatedTask = await store.updateTask(studentId(res), req.params.id, {
    done,
    estimatedHours,
    dueWeek,
    // Blank text clears the description, like null (#310).
    description: typeof description === 'string' ? description.trim() || null : description,
  });

  res.json(updatedTask);
});

/**
 * POST /courses/:id/reviews
 * Body: { title: string, hours: number (more than 0, up to 100), comment?: string }.
 * Saves how long an assignment took. 201 with the new review, 400 if a field
 * is invalid, 404 if the course is unknown.
 */
app.post('/courses/:id/reviews', async (req, res) => {
  const course = await store.getCourse(studentId(res), req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }

  const { title, hours, comment } = req.body ?? {};

  // Check every field before saving anything (same idea as PATCH /tasks).
  if (typeof title !== 'string' || title.trim() === '') {
    res.status(400).json({ error: 'title must name the assignment' });
    return;
  }

  if (!isValidHours(hours)) {
    res.status(400).json({ error: 'hours must be a number more than 0 and up to 100' });
    return;
  }

  if (comment !== undefined && typeof comment !== 'string') {
    res.status(400).json({ error: 'comment must be text' });
    return;
  }

  const review = await store.addReview({
    courseId: course.id,
    title: title.trim(),
    hours,
    comment: comment?.trim() ?? '',
  });

  res.status(201).json(review); // 201 = "Created"
});

/**
 * GET /courses/:id/reviews
 * Returns every review of one course, or 404 if the course is unknown.
 */
app.get('/courses/:id/reviews', async (req, res) => {
  const course = await store.getCourse(studentId(res), req.params.id);
  if (!course) {
    res.status(404).json({ error: 'Course not found' });
    return;
  }

  const reviews = await store.listReviews(course.id);
  res.json(reviews);
});

/**
 * POST /tasks
 * Body: { tasks: [{ courseId, title, dueWeek (1 to the student's semester weeks, #320), estimatedHours (more than 0, up to 100, or null) }] }.
 * US-30: adds the assignments a student reviewed. All or nothing: if any task
 * is invalid, none are added. 201 with the new tasks, 400 with a message.
 */
app.post('/tasks', async (req, res) => {
  const { tasks } = req.body ?? {};
  if (!Array.isArray(tasks) || tasks.length === 0) {
    res.status(400).json({ error: 'tasks must be a list with at least one task' });
    return;
  }

  const courseIds = new Set((await store.listCourses(studentId(res))).map((course) => course.id));
  const weeks = await store.getSemesterWeeks(studentId(res));

  // Check every task before adding any (same idea as PATCH /tasks/:id).
  for (const [i, t] of tasks.entries()) {
    const n = i + 1; // "Task 1" reads better than "Task 0"

    if (!courseIds.has(t?.courseId)) {
      res.status(400).json({ error: `Task ${n}: courseId must be one of your courses` });
      return;
    }

    if (typeof t.title !== 'string' || t.title.trim() === '') {
      res.status(400).json({ error: `Task ${n}: title must name the assignment` });
      return;
    }

    if (!isWeekIn(t.dueWeek, weeks)) {
      res.status(400).json({ error: `Task ${n}: dueWeek must be a whole number from 1 to ${weeks}` });
      return;
    }

    if (
      t.estimatedHours !== null &&
      !isValidHours(t.estimatedHours)
    ) {
      res.status(400).json({ error: `Task ${n}: estimatedHours must be more than 0 and up to 100, or null` });
      return;
    }
  }

  // Only now, with everything checked, change the data.
  const added = await store.addTasks(
    studentId(res),
    tasks.map((t) => ({
      courseId: t.courseId,
      title: t.title.trim(),
      dueWeek: t.dueWeek,
      estimatedHours: t.estimatedHours,
    }))
  );
  res.status(201).json(added); // 201 = "Created"
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const error = err as { status?: number; type?: string };

  if (error.status === 413 || error.type === 'entity.too.large') {
    res.status(413).json({
      error: 'Request entity too large',
    });
    return;
  }

  // express.json() could not read the body. That's the client's mistake,
  // so answer 400 and don't log it as a server failure.
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Body must be valid JSON' });
    return;
  }

  console.error('API request failed:', err);

  if (err instanceof DatabaseError) {
    res.status(503).json({
      error: 'Database unavailable',
    });
    return;
  }

  res.status(500).json({
    error: 'Internal server error',
  });
});