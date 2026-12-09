import express from 'express';
import type { Store } from '../data/store';
import { fetchCalendar } from './fetch-calendar';
import { isValidHours, isWeekIn } from '../rules';
import { findChanges } from './changes';
import { localCalendarDate, parseIcs, type CalendarEvent } from './ics';
import { allowedCalendarHosts, checkCalendarLink } from './link';
import { buildProposals } from './proposals';
import { resolveSemesterStart } from '../weeks';

/**
 * The student's calendar, fetched fresh and read, or the answer to send
 * when it cannot be: 409 with no saved link, and the link's 400, 422 or
 * 502 in plain words when it stopped working.
 */
export async function loadCalendar(
  store: Store,
  userId: string,
  fetchFn: typeof fetch = fetch,
  hosts: () => string[] = () => allowedCalendarHosts()
): Promise<{ ok: true; events: CalendarEvent[] } | { ok: false; status: number; error: string }> {
  const link = await store.getCalendarLink(userId);
  if (!link) return { ok: false, status: 409, error: 'Save your Moodle calendar link first.' };

  // Checked again, in case the allowed hosts changed since it was saved.
  const checked = checkCalendarLink(link.url, hosts());
  if (!checked.ok) return { ok: false, status: 400, error: `${checked.problem} Save a new link.` };

  const fetched = await fetchCalendar(checked.url, fetchFn);
  if (!fetched.ok) return { ok: false, status: fetched.reason === 'unreachable' ? 502 : 422, error: fetched.problem };
  return { ok: true, events: parseIcs(fetched.text) };
}

export function calendarDueDates(events: CalendarEvent[]): Map<string, string> {
  const dates = new Map<string, string>();
  for (const event of events) {
    if (!dates.has(event.uid)) {
      dates.set(event.uid, localCalendarDate(event.start, event.timeZone).toISOString().slice(0, 10));
    }
  }
  return dates;
}

/**
 * A student's Moodle calendar link (US-48, #164). Mounted at /calendar, behind login.
 *
 * GET  /calendar/link            -> { saved: boolean, savedAt: string | null }
 * GET  /calendar/events          -> { proposals, enrichments, skipped, alreadyAdded, outsideSemester } (#165, #254)
 * POST /calendar/events { tasks, enrichments, skipped } -> 201 { tasks }            (#165, #248, #254)
 * GET  /calendar/changes         -> { changes, newEvents }                          (US-50, #166)
 * POST /calendar/changes { accept, keep } -> { tasks, removedTaskIds }              (US-50, #166)
 * POST /calendar/link { url }     -> 200 { saved: true, savedAt }
 *                                   400 the link is not an allowed https Moodle link
 *                                   422 Moodle answered, but not with a calendar
 *                                   502 Moodle could not be reached
 *
 * The link is checked, fetched once to make sure it gives a calendar, and
 * only then saved, replacing any earlier one. It holds a private token, so
 * no answer ever contains it, and nothing here logs it.
 *
 * GET /calendar/events reads the saved calendar and proposes its events as
 * tasks to review (see proposals.ts); nothing is saved. 409 when no link is
 * saved, and the same 400, 422 or 502 as above when the link no longer works,
 * in plain words. POST /calendar/events adds the tasks the student kept, all
 * or nothing, and records which event each came from, so it is not offered
 * again. The events the student removed are sent as `skipped` and remembered,
 * so they are not offered again either (#254); GET lists them apart, as
 * `skipped`, and adding one later forgets the skip.
 *
 * GET /calendar/changes compares the events added before with a fresh copy
 * of the calendar (see changes.ts) and says how many new events wait for
 * review. POST /calendar/changes settles changes by event id: an accepted
 * move changes the task's week, an accepted removal deletes the task, and
 * "keep" leaves the task as it is and stops showing that change. The changes
 * are found again from a fresh copy first, so only real, current changes
 * are applied.
 *
 * fetchFn, hosts and the clock are parameters, so tests never fetch a real
 * address and can fix today's date.
 */
export function calendarRouter(
  store: Store,
  fetchFn: typeof fetch = fetch,
  hosts: () => string[] = () => allowedCalendarHosts(),
  now: () => Date = () => new Date()
) {
  const router = express.Router();

  router.get('/link', async (_req, res) => {
    const userId: string = res.locals.session.user.id;
    const link = await store.getCalendarLink(userId);
    res.json({ saved: link !== null, savedAt: link?.savedAt ?? null });
  });

  router.post('/link', async (req, res) => {
    const userId: string = res.locals.session.user.id;

    const checked = checkCalendarLink(req.body?.url, hosts());
    if (!checked.ok) {
      res.status(400).json({ error: checked.problem });
      return;
    }

    const fetched = await fetchCalendar(checked.url, fetchFn);
    if (!fetched.ok) {
      res.status(fetched.reason === 'unreachable' ? 502 : 422).json({ error: fetched.problem });
      return;
    }

    const link = await store.saveCalendarLink(userId, checked.url);
    res.json({ saved: true, savedAt: link.savedAt });
  });

  router.get('/events', async (_req, res) => {
    const userId: string = res.locals.session.user.id;
    const calendar = await loadCalendar(store, userId, fetchFn, hosts);
    if (!calendar.ok) {
      res.status(calendar.status).json({ error: calendar.error });
      return;
    }

    const semester = await store.getSemester(userId);
    // An event already added as a task, or already used to enrich one, is not
    // offered again (#248).
    const imported = new Set([
      ...(await store.listCalendarImports(userId)).map((row) => row.eventId),
      ...(await store.listCalendarEnrichments(userId)).map((row) => row.eventId),
    ]);
    const start = resolveSemesterStart(semester, now());
    const built = buildProposals(calendar.events, semester.courses, semester.tasks, imported, start, semester.semesterWeeks);
    // Events the student removed while reviewing are not offered again (#254),
    // but are sent apart so the review screen can bring them back.
    const skips = new Set(await store.listCalendarSkips(userId));
    res.json({
      ...built,
      proposals: built.proposals.filter((p) => !skips.has(p.eventId)),
      skipped: built.proposals.filter((p) => skips.has(p.eventId)),
    });
  });

  router.get('/changes', async (_req, res) => {
    const userId: string = res.locals.session.user.id;
    const calendar = await loadCalendar(store, userId, fetchFn, hosts);
    if (!calendar.ok) {
      res.status(calendar.status).json({ error: calendar.error });
      return;
    }

    const semester = await store.getSemester(userId);
    const imports = await store.listCalendarImports(userId);
    const start = resolveSemesterStart(semester, now());
    const imported = new Set(imports.map((row) => row.eventId));
    const skips = new Set(await store.listCalendarSkips(userId));
    res.json({
      changes: findChanges(calendar.events, imports, semester.tasks, start, semester.semesterWeeks),
      // A skipped event (#254) is not new: it was seen and removed.
      newEvents: buildProposals(calendar.events, semester.courses, semester.tasks, imported, start, semester.semesterWeeks).proposals.filter(
        (p) => !skips.has(p.eventId)
      ).length,
    });
  });

  router.post('/changes', async (req, res) => {
    const userId: string = res.locals.session.user.id;
    const { accept = [], keep = [] } = req.body ?? {};
    const isIdList = (value: unknown): value is string[] =>
      Array.isArray(value) && value.every((id) => typeof id === 'string' && id.trim() !== '');
    if (!isIdList(accept) || !isIdList(keep) || accept.length + keep.length === 0) {
      res.status(400).json({ error: 'accept and keep must be lists of event ids, with at least one between them' });
      return;
    }
    if (accept.some((id) => keep.includes(id))) {
      res.status(400).json({ error: 'An event cannot be both accepted and kept' });
      return;
    }

    const calendar = await loadCalendar(store, userId, fetchFn, hosts);
    if (!calendar.ok) {
      res.status(calendar.status).json({ error: calendar.error });
      return;
    }
    const semester = await store.getSemester(userId);
    const imports = await store.listCalendarImports(userId);
    const changes = findChanges(calendar.events, imports, semester.tasks, resolveSemesterStart(semester, now()), semester.semesterWeeks);

    const tasks = [];
    const removedTaskIds: string[] = [];
    const forget: string[] = [];
    const rerecord = [];
    const dates = calendarDueDates(calendar.events);
    for (const change of changes) {
      const accepted = accept.includes(change.eventId);
      if (!accepted && !keep.includes(change.eventId)) continue; // not settled this time
      if (change.kind === 'moved') {
        if (accepted) {
          const updated = await store.updateTask(userId, change.taskId, { dueWeek: change.toWeek });
          if (updated) tasks.push(updated);
        }
        // Either way, the record now holds the calendar's week, so this change stops showing.
        rerecord.push({ eventId: change.eventId, taskId: change.taskId, dueWeek: change.toWeek, dueDate: dates.get(change.eventId) });
      } else {
        if (accepted && (await store.deleteTask(userId, change.taskId))) removedTaskIds.push(change.taskId);
        forget.push(change.eventId);
      }
    }
    await store.recordCalendarImports(userId, rerecord);
    await store.deleteCalendarImports(userId, forget);
    res.json({ tasks, removedTaskIds });
  });

  router.post('/events', async (req, res) => {
    const userId: string = res.locals.session.user.id;
    const { tasks, enrichments, skipped } = req.body ?? {};
    const taskList = Array.isArray(tasks) ? tasks : [];
    const enrichList = Array.isArray(enrichments) ? enrichments : [];
    if (!Array.isArray(tasks) && !Array.isArray(enrichments) && skipped === undefined) {
      res.status(400).json({ error: 'Send a list of tasks, enrichments, or both' });
      return;
    }
    // The events the student removed while reviewing (#254), remembered so they are not offered again.
    if (
      skipped !== undefined &&
      !(Array.isArray(skipped) && skipped.every((id) => typeof id === 'string' && id.trim() !== ''))
    ) {
      res.status(400).json({ error: 'skipped must be a list of event ids' });
      return;
    }
    const skipList: string[] = skipped ?? [];
    if (taskList.length + enrichList.length + skipList.length === 0) {
      res.status(400).json({ error: 'Add at least one task or description' });
      return;
    }
    if (taskList.some((t) => skipList.includes(t?.eventId))) {
      res.status(400).json({ error: 'An event cannot be both added and skipped' });
      return;
    }

    const courseIds = new Set((await store.listCourses(userId)).map((course) => course.id));
    const imported = new Set((await store.listCalendarImports(userId)).map((row) => row.eventId));
    const enriched = new Set((await store.listCalendarEnrichments(userId)).map((row) => row.eventId));
    const eventIds = new Set<string>();
    const weeks = await store.getSemesterWeeks(userId);

    // Check every task before adding any, like POST /tasks.
    for (const [i, t] of taskList.entries()) {
      const n = i + 1;
      if (typeof t?.eventId !== 'string' || t.eventId.trim() === '') {
        res.status(400).json({ error: `Task ${n}: eventId must name the calendar event` });
        return;
      }
      if (eventIds.has(t.eventId) || imported.has(t.eventId) || enriched.has(t.eventId)) {
        res.status(409).json({ error: `Task ${n}: that calendar event was already added` });
        return;
      }
      eventIds.add(t.eventId);
      if (!courseIds.has(t.courseId)) {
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
      const hours = t.estimatedHours ?? null;
      if (hours !== null && !isValidHours(hours)) {
        res.status(400).json({ error: `Task ${n}: estimatedHours must be more than 0 and up to 100, or null` });
        return;
      }
    }

    // Check every enrichment before applying any. Each must name one of the
    // student's own tasks and a calendar event that is not already used.
    const taskIds = new Set((await store.listTasks(userId, {})).map((task) => task.id));
    for (const [i, e] of enrichList.entries()) {
      const n = i + 1;
      if (typeof e?.eventId !== 'string' || e.eventId.trim() === '') {
        res.status(400).json({ error: `Description ${n}: eventId must name the calendar event` });
        return;
      }
      if (typeof e?.taskId !== 'string' || !taskIds.has(e.taskId)) {
        res.status(400).json({ error: `Description ${n}: taskId must be one of your tasks` });
        return;
      }
      if (eventIds.has(e.eventId) || imported.has(e.eventId) || enriched.has(e.eventId)) {
        res.status(409).json({ error: `Description ${n}: that calendar event was already added` });
        return;
      }
      eventIds.add(e.eventId);
    }

    const calendar = taskList.length + enrichList.length > 0
      ? await loadCalendar(store, userId, fetchFn, hosts)
      : null;
    // Task-only imports can still save the reviewed week while Moodle is offline.
    // Enrichments need the current Moodle text before any writes.
    if (calendar && !calendar.ok && enrichList.length > 0) {
      res.status(calendar.status).json({ error: calendar.error });
      return;
    }
    const dueDates = calendarDueDates(calendar?.ok ? calendar.events : []);

    // Calendar events carry no hours, so a task has none unless the student typed some (US-13).
    const added = await store.addTasks(
      userId,
      taskList.map((t) => ({
        courseId: t.courseId,
        title: t.title.trim(),
        dueWeek: t.dueWeek,
        estimatedHours: t.estimatedHours ?? null,
      }))
    );
    await store.recordCalendarImports(
      userId,
      added.map((task, i) => ({
        eventId: taskList[i].eventId, taskId: task.id, dueWeek: task.dueWeek,
        ...(dueDates.has(taskList[i].eventId) ? { dueDate: dueDates.get(taskList[i].eventId) } : {}),
      }))
    );
    // An event brought back after being skipped is no longer skipped.
    await store.deleteCalendarSkips(userId, taskList.map((t) => t.eventId));
    await store.recordCalendarSkips(userId, skipList);

    // Copy each accepted event's description onto its existing task, verbatim.
    // The event's description is re-read from a fresh calendar so the model
    // (or a stale client) never decides what text lands on the task (#248).
    if (enrichList.length > 0 && calendar?.ok) {
      const descriptionByEvent = new Map(calendar.events.map((event) => [event.uid, event.description]));
      const applied = [];
      for (const e of enrichList) {
        const description = descriptionByEvent.get(e.eventId);
        if (description === undefined) continue; // the event no longer has one
        const updated = await store.updateTask(userId, e.taskId, { description });
        if (updated) applied.push({ eventId: e.eventId, taskId: e.taskId });
      }
      await store.recordCalendarEnrichments(userId, applied);
    }

    res.status(201).json({ tasks: added });
  });

  return router;
}
