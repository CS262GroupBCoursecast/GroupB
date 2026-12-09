import Constants from 'expo-constants';
import { Course, Semester, Task, WeekHours } from './types';

/**
 * Talking to the server. Everything the app knows about the outside world
 * goes through here, so the screens never call fetch themselves.
 */

const SERVER_PORT = 3000;

/**
 * Works out where the server lives.
 *
 *  1. EXPO_PUBLIC_API_URL, if it is set, always wins.
 *  2. While developing, use the address of the computer running Expo (the
 *     phone already knows it, because that is where it loaded the app from)
 *     with the server's port. This is what makes a phone work with no setup.
 *  3. In a release build there is nothing sensible to guess, so refuse.
 *     A release must never quietly talk to localhost.
 *
 * Takes its inputs as arguments so the rules can be tested without Expo.
 */
export function resolveBaseUrl({
  configured,
  hostUri,
  isDev,
}: {
  configured: string | undefined;
  /** Expo's "address:port" of the dev machine, when there is one. */
  hostUri: string | null | undefined;
  isDev: boolean;
}): string {
  if (configured) return configured.replace(/\/+$/, '');
  if (isDev) {
    const host = hostUri?.split(':')[0];
    return `http://${host || 'localhost'}:${SERVER_PORT}`;
  }
  throw new Error('The server address is not set (EXPO_PUBLIC_API_URL)');
}

/**
 * True for any non-null object. The return type Record<string, unknown> means
 * "an object with string keys whose values we know nothing about yet". That
 * is what lets the checks below read value.label and test its type, where
 * TypeScript would refuse to read any property of a plain unknown.
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * A shallow check that the server sent something shaped like a Semester.
 * It looks at the top-level fields only, not every task. That is enough to
 * catch the wrong URL or a server that answered with something else.
 */
function isSemester(value: unknown): value is Semester {
  return (
    isObject(value) &&
    typeof value.label === 'string' &&
    typeof value.currentWeek === 'number' &&
    typeof value.weeklyCapacity === 'number' &&
    Array.isArray(value.courses) &&
    Array.isArray(value.tasks)
  );
}

/** Where the server is, for this run of the app. */
export function serverBaseUrl(): string {
  return resolveBaseUrl({
    configured: process.env.EXPO_PUBLIC_API_URL,
    hostUri: Constants.expoConfig?.hostUri,
    isDev: __DEV__,
  });
}

/** What a student sees when the server says their session has ended (401). */
export const SESSION_ENDED_MESSAGE = 'Your session has ended. Please log in again.';

/**
 * How requests prove who is asking (US-20), set by the session while a
 * student is signed in with the server. Null in sample-data mode and in
 * tests, and then requests go out exactly as they did before accounts.
 */
export type RequestAuth = {
  /** Read again for every request, so a new sign-in is used straight away. */
  options: () => Promise<RequestInit>;
  /** Called when the server answers 401: the student has to log in again. */
  onSessionEnded: () => void;
  onResponse?: (response: Response, sent: RequestInit) => void;
};

let requestAuth: RequestAuth | null = null;

export function setRequestAuth(auth: RequestAuth | null): void {
  requestAuth = auth;
}

/**
 * Sends one request to our server, with the session added. Rejects with a
 * message the user can read when the server cannot be reached, or when it
 * says the session has ended. Every other answer is the caller's to check.
 */
async function send(path: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  const baseUrl = serverBaseUrl();
  const auth = requestAuth;
  const extra = auth === null ? {} : await auth.options();

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      ...extra,
      headers: { ...init.headers, ...(extra.headers as Record<string, string> | undefined) },
    });
  } catch {
    // fetch only rejects when it could not talk to the server at all.
    throw new Error(`Could not reach the server at ${baseUrl}`);
  }

  if (response.status === 401 && auth !== null) {
    auth.onSessionEnded();
    throw new Error(SESSION_ENDED_MESSAGE);
  }
  auth?.onResponse?.(response, extra);
  return response;
}

/** GET /semester. Rejects with a message the user can read. */
export async function fetchSemester(): Promise<Semester> {
  const response = await send('/semester');

  // fetch does not reject on an HTTP error status, so check it ourselves.
  if (!response.ok) {
    throw new Error(`The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isSemester(json)) {
    throw new Error('The server sent invalid semester data');
  }
  return json;
}

/** Loads the sample, or the semester already saved if another request got there first. */
export async function loadSampleSemester(): Promise<Semester> {
  const response = await send('/semester/sample', { method: 'POST' });
  if (response.status === 409) return fetchSemester();
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isSemester(json)) throw new Error('The server sent invalid semester data');
  return json;
}

/** Clears the current semester only after the caller has obtained confirmation (#305). */
export async function startNewSemester(): Promise<Semester> {
  const response = await send('/semester/new', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: true }),
  });
  if (!response.ok) throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  const json: unknown = await response.json();
  if (!isSemester(json) || json.courses.length !== 0 || json.tasks.length !== 0 || json.semesterStartDate !== null ||
      !Array.isArray(json.weekHours) || json.weekHours.length !== 0) {
    throw new Error('The server did not confirm an empty new semester');
  }
  return json;
}

/**
 * POST /semester/sample/clear (#262). Takes the sample back out and returns
 * the semester left. A 409 means it was already cleared (another tap or
 * device got there first), so the saved semester is fetched instead.
 */
export async function clearSampleSemester(): Promise<Semester> {
  const response = await send('/semester/sample/clear', { method: 'POST' });
  if (response.status === 409) return fetchSemester();
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isSemester(json)) throw new Error('The server sent invalid semester data');
  return json;
}

/**
 * PATCH /semester (US-32). Saves the hours the student has each week, and
 * returns the hours the server now holds. Rejects with a message the user
 * can read.
 */
export async function saveWeeklyCapacity(hours: number): Promise<number> {
  const response = await send(`/semester`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ weeklyCapacity: hours }),
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isSemester(json)) {
    throw new Error('The server sent invalid semester data');
  }
  return json.weeklyCapacity;
}

/**
 * PATCH /semester (#259). Saves the day the student's semester began, as
 * YYYY-MM-DD, and returns the date the server now holds (or null when it was
 * cleared). Rejects with a message the user can read.
 */
export async function saveSemesterStartDate(date: string): Promise<string | null> {
  const response = await send(`/semester`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ semesterStartDate: date }),
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isSemester(json)) {
    throw new Error('The server sent invalid semester data');
  }
  return json.semesterStartDate ?? null;
}

/**
 * PATCH /semester (#320). Saves how many weeks the semester has, 1 to 30, and
 * returns the length the server now holds. Rejects with a message the user
 * can read.
 */
export async function saveSemesterWeeks(weeks: number): Promise<number> {
  const response = await send(`/semester`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ semesterWeeks: weeks }),
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isSemester(json)) {
    throw new Error('The server sent invalid semester data');
  }
  return json.semesterWeeks ?? weeks;
}

/**
 * PATCH /semester/weeks/:week (#148). Gives one week its own hours, or clears
 * them with null so the weekly number applies again. Returns every week that
 * has its own hours, as the server now holds them. Rejects with a message the
 * user can read.
 */
export async function saveWeekHours(week: number, hours: number | null): Promise<WeekHours[]> {
  const response = await send(`/semester/weeks/${week}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hours }),
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (
    !Array.isArray(json) ||
    !json.every((w) => isObject(w) && typeof w.week === 'number' && typeof w.hours === 'number')
  ) {
    throw new Error('The server sent invalid week hours');
  }
  return json as WeekHours[];
}

/** The text the server read out of a syllabus PDF. */
export type SyllabusText = {
  /** Every line of the PDF in reading order, separated by "\n". */
  text: string;
  pageCount: number;
  lineCount: number;
  /** Pages with no text, numbered from 1. Usually scanned images. */
  pagesWithoutText: number[];
};

function isSyllabusText(value: unknown): value is SyllabusText {
  return (
    isObject(value) &&
    typeof value.text === 'string' &&
    typeof value.pageCount === 'number' &&
    typeof value.lineCount === 'number' &&
    Array.isArray(value.pagesWithoutText) &&
    value.pagesWithoutText.every((page) => typeof page === 'number')
  );
}

/** The server's own explanation of a failed request, if it sent one. */
async function serverErrorMessage(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    return isObject(body) && typeof body.error === 'string' && body.error !== '' ? body.error : null;
  } catch {
    return null;
  }
}

/**
 * POST /syllabus/text. Sends a syllabus PDF and gets its text back, one line
 * per line of the PDF, ready for the syllabus scanner from US-24.
 *
 * Rejects with a message the user can read. When the PDF itself is the
 * problem (scanned, locked, damaged, too big), that message is the server's,
 * because it says what to do about it: "try a PDF where you can select the
 * text, or paste the syllabus text instead".
 */
export async function extractSyllabusText(pdf: Blob | ArrayBuffer | Uint8Array): Promise<SyllabusText> {
  const response = await send(`/syllabus/text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/pdf' },
    body: pdf as BodyInit,
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isSyllabusText(json)) {
    throw new Error('The server sent invalid syllabus text');
  }
  return json;
}
/** An assignment the AI read in a syllabus. A week or hours it was not sure of are null. */
export type AiAssignment = {
  title: string;
  dueWeek: number | null;
  estimatedHours: number | null;
};

/** What the AI read in a syllabus, already checked by the server (issue #145). */
export type AiReading = {
  assignments: AiAssignment[];
  weights: { label: string; percent: number }[];
  policies: { absencesAllowed: number | null; dropRule: string | null };
  /** Items in the AI's answer the server threw away for not fitting. */
  dropped: number;
};

const isNumberOrNull = (value: unknown): value is number | null =>
  value === null || typeof value === 'number';

function isAiReading(value: unknown): value is AiReading {
  return (
    isObject(value) &&
    Array.isArray(value.assignments) &&
    value.assignments.every(
      (a) =>
        isObject(a) && typeof a.title === 'string' && isNumberOrNull(a.dueWeek) && isNumberOrNull(a.estimatedHours)
    ) &&
    Array.isArray(value.weights) &&
    value.weights.every((w) => isObject(w) && typeof w.label === 'string' && typeof w.percent === 'number') &&
    isObject(value.policies) &&
    isNumberOrNull(value.policies.absencesAllowed) &&
    (value.policies.dropRule === null || typeof value.policies.dropRule === 'string') &&
    typeof value.dropped === 'number'
  );
}

/**
 * GET /ai/status. True when the server has an AI to read syllabi with. Any
 * problem (no server, no session, an older server) counts as "no", so the
 * app falls back to its simple scanner and never shows an error for this.
 */
export async function getAiStatus(): Promise<boolean> {
  try {
    const response = await send('/ai/status');
    if (!response.ok) return false;
    const json: unknown = await response.json();
    return isObject(json) && json.available === true;
  } catch {
    return false;
  }
}

/**
 * POST /ai/syllabus. Sends syllabus text and gets back what the AI read in
 * it. This takes about 30 seconds, so the caller shows a waiting message.
 *
 * Rejects with a message the user can read. The server's own message is used
 * when it sent one, since it says what to do.
 */
export async function readSyllabusWithAi(text: string, weeks?: number): Promise<AiReading> {
  const response = await send('/ai/syllabus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // #320: the semester's length, so the reading keeps weeks inside it.
    body: JSON.stringify(weeks === undefined ? { text } : { text, weeks }),
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isAiReading(json)) {
    throw new Error('The server sent an invalid reading');
  }
  return json;
}

/** One assignment to add with POST /tasks. The server gives it its id. */
export type NewTask = {
  courseId: string;
  title: string;
  dueWeek: number;
  estimatedHours: number | null;
};

/**
 * POST /tasks (US-30). Adds the reviewed assignments to the semester, all or
 * nothing, and returns them as the server saved them, with their ids.
 * Rejects with a message the user can read.
 */
export async function addTasks(tasks: NewTask[]): Promise<Task[]> {
  // 1. Send them. If the network itself fails, send says so plainly.
  const response = await send('/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tasks }),
  });

  // 2. The server said no (e.g. 400): pass its own message on.
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  // 3. Make sure we got a list back before trusting it.
  const json: unknown = await response.json();
  if (!Array.isArray(json)) {
    throw new Error('The server sent something that is not a list of tasks');
  }
  return json as Task[];
}
/** Editable task fields: completion, hours and due week; the rest stay. */
export type TaskChange = {
  done?: boolean;
  /** null clears the hours. */
  estimatedHours?: number | null;
  dueWeek?: number;
  /** What the assignment is about (#310). null clears it. */
  description?: string | null;
};

/**
 * PATCH /tasks/:id. Saves a task's changed fields (done, hours, which null
 * clears, due week, or description, which null clears) and returns the task as the server now holds
 * it. Rejects with a message the user can read.
 */
export async function updateTask(id: string, change: TaskChange): Promise<Task> {
  const response = await send(`/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (
    !isObject(json) ||
    json.id !== id ||
    typeof json.title !== 'string' ||
    typeof json.dueWeek !== 'number' ||
    typeof json.done !== 'boolean' ||
    !(json.estimatedHours === null || typeof json.estimatedHours === 'number')
  ) {
    throw new Error('The server sent invalid task data');
  }
  return json as Task;
}

/** US-23: one student's report of how long an assignment took them, as the server stored it. */
export type Review = {
  id: string;
  courseId: string;
  title: string;
  hours: number;
  comment: string;
};

/**
 * POST /courses/:id/reviews (US-23). Stores how long a finished assignment
 * took, so the crowd's data is kept. Returns the review as the server saved it.
 * Rejects with a message the user can read.
 */
export async function addReview(
  courseId: string,
  review: { title: string; hours: number; comment?: string }
): Promise<Review> {
  // 1. Send it. If the network itself fails, send says so plainly.
  const response = await send(`/courses/${encodeURIComponent(courseId)}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(review),
  });

  // 2. The server said no (400 or 404): pass its own message on.
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  // 3. Make sure we got a review back before trusting it.
  const json = (await response.json()) as Partial<Review> | null;
  if (json === null || typeof json.id !== 'string') {
    throw new Error('The server sent something that is not a review');
  }
  return json as Review;

}
/** #155: the one check-in question the server chose, worded by code. */
export type CheckinQuestion = {
  courseId: string;
  /** e.g. "CS 262". */
  code: string;
  /** e.g. "Is CS 262 still on schedule?" */
  text: string;
  /** One line of why now, or null when there is none to show. */
  reason: string | null;
};

/** What the student told us: "Yes", "Something changed", or "None of these". */
export type CheckinAnswer = 'on-schedule' | 'changed' | 'none-of-these';

/** A new week and hours for one task, from "Something changed". */
export type CheckinChange = { taskId: string; dueWeek: number; estimatedHours: number | null };

/**
 * GET /checkin (#155). The question to show on the Forecast tab, or null when
 * there is none (no model key on the server, or nothing to ask). Rejects with
 * a message the user can read.
 */
/** Whether the student has saved a Moodle calendar link (#164). The link itself never comes back. */
export type CalendarLinkStatus = {
  saved: boolean;
  /** When it was saved, as an ISO date, or null when there is none. */
  savedAt: string | null;
};

function isCalendarLinkStatus(value: unknown): value is CalendarLinkStatus {
  return (
    isObject(value) &&
    typeof value.saved === 'boolean' &&
    (value.savedAt === null || typeof value.savedAt === 'string')
  );
}

/** GET /calendar/link (#164). Rejects with a message the user can read. */
export async function fetchCalendarLinkStatus(): Promise<CalendarLinkStatus> {
  const response = await send('/calendar/link');
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isCalendarLinkStatus(json)) throw new Error('The server sent an invalid calendar link status');
  return json;
}

/**
 * POST /calendar/link (US-48, #164). The server checks the link is a Moodle
 * calendar link, fetches it once to make sure it gives a calendar, and saves
 * it. Rejects with the server's message (for example "The link must be a
 * calendar link from moodle.calvin.edu."), which is written for the student.
 */
export async function saveCalendarLink(url: string): Promise<CalendarLinkStatus> {
  const response = await send('/calendar/link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isCalendarLinkStatus(json)) throw new Error('The server sent an invalid calendar link status');
  return json;
}

/** One Moodle calendar event, proposed as a task to review (US-49, #165). */
export type CalendarProposal = {
  /** Moodle's id for the event, so it is never added twice. */
  eventId: string;
  title: string;
  dueWeek: number;
  /** The course it was matched to, or null when the student has to place it. */
  courseId: string | null;
  /** Moodle's own name for its course ("CS262-A FA26"), or null when Moodle gives none. */
  moodleCourse?: string | null;
  /** The same course already has a task with this title in this week. */
  alreadyInSemester: boolean;
};

/**
 * A Moodle event that describes an assignment the student already has (#248).
 * Accepting it copies the event's description onto the existing task instead
 * of adding a duplicate.
 */
export type CalendarEnrichment = {
  eventId: string;
  taskId: string;
  /** The event's description, verbatim from Moodle. */
  description: string;
  /** The title of the task it describes, when the server sends one. */
  title?: string;
};

export type CalendarProposals = {
  proposals: CalendarProposal[];
  /** Events that describe an assignment already in the semester (#248). */
  enrichments?: CalendarEnrichment[];
  /** Events the student removed while reviewing before (#254). Not offered, but can be shown again. */
  skipped?: CalendarProposal[];
  /** Events skipped because they were added before. */
  alreadyAdded: number;
  /** Events skipped because they fall outside weeks 1 to 15. */
  outsideSemester: number;
};

/**
 * GET /calendar/events (US-49). Reads the saved Moodle calendar and proposes
 * its events as tasks. Nothing is saved. Rejects with the server's message,
 * such as "Save your Moodle calendar link first." or a link that stopped working.
 */
export async function fetchCalendarEvents(): Promise<CalendarProposals> {
  const response = await send('/calendar/events');
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (
    !isObject(json) ||
    !Array.isArray(json.proposals) ||
    typeof json.alreadyAdded !== 'number' ||
    typeof json.outsideSemester !== 'number' ||
    (json.enrichments !== undefined && !Array.isArray(json.enrichments)) ||
    (json.skipped !== undefined && !Array.isArray(json.skipped)) ||
    ![...json.proposals, ...((json.skipped as unknown[] | undefined) ?? [])].every(
      (p) =>
        isObject(p) &&
        typeof p.eventId === 'string' &&
        typeof p.title === 'string' &&
        typeof p.dueWeek === 'number' &&
        (p.courseId === null || typeof p.courseId === 'string') &&
        (p.moodleCourse === undefined || p.moodleCourse === null || typeof p.moodleCourse === 'string')
    ) ||
    !(json.enrichments ?? []).every(
      (e) =>
        isObject(e) &&
        typeof e.eventId === 'string' &&
        typeof e.taskId === 'string' &&
        typeof e.description === 'string'
    )
  ) {
    throw new Error('The server sent something that is not a list of calendar events');
  }
  return json as CalendarProposals;
}

/** A calendar event the student kept, as it will be added. */
export type NewCalendarTask = {
  eventId: string;
  courseId: string;
  title: string;
  dueWeek: number;
  estimatedHours: number | null;
};

/**
 * POST /calendar/events (US-49). Adds the kept events as tasks, all or
 * nothing, and returns them with their ids. Optionally, `enrichments` (#248)
 * copies a matched event's description onto an existing task instead of adding
 * a duplicate. `skipped` (#254) names the events the student removed, so they
 * are not offered again. Rejects with the server's message.
 */
export async function addCalendarEvents(
  tasks: NewCalendarTask[],
  enrichments: { eventId: string; taskId: string }[] = [],
  skipped: string[] = []
): Promise<Task[]> {
  const response = await send('/calendar/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tasks, enrichments, skipped }),
  });
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isObject(json) || !Array.isArray(json.tasks)) {
    throw new Error('The server sent something that is not a list of tasks');
  }
  return json.tasks as Task[];
}

/** A deadline that changed in Moodle since it was added (US-50, #166). */
export type CalendarChange =
  | { kind: 'moved'; eventId: string; taskId: string; title: string; fromWeek: number; toWeek: number }
  | { kind: 'removed'; eventId: string; taskId: string; title: string; week: number };

export type CalendarChanges = {
  changes: CalendarChange[];
  /** New events waiting for review (US-49). */
  newEvents: number;
};

function isCalendarChange(value: unknown): value is CalendarChange {
  if (!isObject(value) || typeof value.eventId !== 'string' || typeof value.taskId !== 'string' || typeof value.title !== 'string') {
    return false;
  }
  if (value.kind === 'moved') return typeof value.fromWeek === 'number' && typeof value.toWeek === 'number';
  return value.kind === 'removed' && typeof value.week === 'number';
}

/**
 * GET /calendar/changes (US-50). Compares the events added before with a
 * fresh copy of the Moodle calendar. null when no link is saved, since then
 * there is nothing to check. Rejects with the server's message when the link
 * stopped working, which is written for the student.
 */
export async function fetchCalendarChanges(): Promise<CalendarChanges | null> {
  const response = await send('/calendar/changes');
  if (response.status === 409) return null;
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isObject(json) || !Array.isArray(json.changes) || typeof json.newEvents !== 'number' || !json.changes.every(isCalendarChange)) {
    throw new Error('The server sent something that is not a list of calendar changes');
  }
  return json as CalendarChanges;
}

/**
 * POST /calendar/changes (US-50). Accepts some changes (a moved task changes
 * week, a removed one is deleted) and keeps the student's own version of
 * others. Returns the tasks that changed and the ids of those deleted.
 */
export async function settleCalendarChanges(choice: {
  accept: string[];
  keep: string[];
}): Promise<{ tasks: Task[]; removedTaskIds: string[] }> {
  const response = await send('/calendar/changes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(choice),
  });
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isObject(json) || !Array.isArray(json.tasks) || !Array.isArray(json.removedTaskIds)) {
    throw new Error('The server sent something that is not the settled changes');
  }
  return json as { tasks: Task[]; removedTaskIds: string[] };
}

/** A reminder the server handed out (#156, AI screen 3), within code's limits. */
export type Reminder = {
  taskId: string;
  courseId: string;
  /** e.g. "CS 262". */
  code: string;
  /** The assignment, e.g. "Prototype demo". */
  title: string;
  /** One action and one number, e.g. "Start it this week: 6 hours, due week 4." */
  text: string;
  /** How many reminders today, this one included, and the most there can be: "1 of 2 today". */
  countToday: number;
  maxPerDay: number;
};

/**
 * POST /reminders (#156). Asks for a reminder now; the server records the
 * one it gives, so the limits count it. null when there is none to show:
 * no AI set up, the day's limit reached, or nothing due soon. Rejects with a
 * message the user can read.
 */
export async function fetchReminder(): Promise<Reminder | null> {
  const response = await send('/reminders', { method: 'POST' });
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isObject(json) || !('reminder' in json)) {
    throw new Error('The server sent something that is not a reminder');
  }
  const r = json.reminder;
  if (r === null) return null;
  if (
    !isObject(r) ||
    typeof r.taskId !== 'string' ||
    typeof r.code !== 'string' ||
    typeof r.title !== 'string' ||
    typeof r.text !== 'string' ||
    typeof r.countToday !== 'number' ||
    typeof r.maxPerDay !== 'number'
  ) {
    throw new Error('The server sent something that is not a reminder');
  }
  return r as Reminder;
}

export async function fetchCheckinQuestion(): Promise<CheckinQuestion | null> {
  const response = await send('/checkin');
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isObject(json) || !('question' in json)) {
    throw new Error('The server sent something that is not a check-in question');
  }
  const q = json.question;
  if (q === null) return null;
  if (!isObject(q) || typeof q.courseId !== 'string' || typeof q.text !== 'string') {
    throw new Error('The server sent something that is not a check-in question');
  }
  return q as CheckinQuestion;
}

/**
 * POST /checkin (#155). Saves the student's answer, and for "changed" the new
 * weeks and hours. Returns the tasks as the server saved them. Rejects with a
 * message the user can read.
 */
export async function answerCheckin(
  courseId: string,
  answer: CheckinAnswer,
  changes?: CheckinChange[]
): Promise<Task[]> {
  const response = await send('/checkin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes === undefined ? { courseId, answer } : { courseId, answer, changes }),
  });

  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }

  const json: unknown = await response.json();
  if (!isObject(json) || !Array.isArray(json.tasks)) {
    throw new Error('The server sent something that is not a check-in answer');
  }
  return json.tasks as Task[];
}



/** A shared course, with the current student's enrollment status. */
export type CatalogCourse = Course & { enrolled: boolean };

function isCourse(value: unknown): value is Course {
  return isObject(value) && typeof value.id === 'string' && typeof value.code === 'string' &&
    typeof value.name === 'string' && (value.attendance === null ||
      (isObject(value.attendance) && typeof value.attendance.allowed === 'number' &&
        typeof value.attendance.used === 'number'));
}

/** GET /catalog. Searching never joins a course. */
export async function searchCatalog(q: string): Promise<CatalogCourse[]> {
  const response = await send('/catalog?q=' + encodeURIComponent(q));
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!Array.isArray(json) || !json.every((course) => isObject(course) && typeof course.enrolled === 'boolean' && isCourse(course))) {
    throw new Error('The server sent invalid course data');
  }
  return json as CatalogCourse[];
}

/** POST /courses/:id/enroll. A repeated enrollment returns the same course. */
export async function enrollInCourse(id: string): Promise<Course> {
  const response = await send('/courses/' + encodeURIComponent(id) + '/enroll', { method: 'POST' });
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isCourse(json)) throw new Error('The server sent invalid course data');
  return json;
}

/**
 * POST /courses/:id/leave. Takes the course out of the student's semester,
 * with their work for it, and returns the ids of the tasks the server removed.
 */
export async function leaveCourse(id: string): Promise<string[]> {
  const response = await send('/courses/' + encodeURIComponent(id) + '/leave', { method: 'POST' });
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isObject(json) || !Array.isArray(json.removedTaskIds) || !json.removedTaskIds.every((id) => typeof id === 'string')) {
    throw new Error('The server sent invalid data');
  }
  return json.removedTaskIds as string[];
}

/** POST /courses. An existing code requires a separate, explicit enrollment. */
export async function createCourse(input: { code: string; name: string }): Promise<
  { created: true; course: Course } | { created: false; course: Course }
> {
  const response = await send('/courses', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
  });
  if (response.status === 409) {
    const json: unknown = await response.json();
    if (!isObject(json) || !isCourse(json.course)) throw new Error('The server sent invalid course data');
    return { created: false, course: json.course };
  }
  if (!response.ok) {
    throw new Error((await serverErrorMessage(response)) ?? `The server answered ${response.status}`);
  }
  const json: unknown = await response.json();
  if (!isCourse(json)) throw new Error('The server sent invalid course data');
  return { created: true, course: json };
}
