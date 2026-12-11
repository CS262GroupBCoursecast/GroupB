# Code walkthrough

Read this once, top to bottom, and you will know the whole prototype. That is the goal — every one of us has to be able to explain any file in here.

For *what* we are building and why, see [PRODUCT_DESIGN.md](design/PRODUCT_DESIGN.md). This document is only about the code.

---

## Running it

From the repo root:

```bash
npm run install:all     # installs client and server dependencies
npm run web             # opens the app in a browser
npm test                # runs all the client tests
npm run test:server     # runs all the server tests
```

Or from `client/`:

```bash
npx expo start          # then press w for web, or scan the QR code with Expo Go
```

**On your phone:** install Expo Go from the App Store, run `npx expo start`, scan the QR code. No Apple Developer account, no build step.

### With the server (the default)

The app loads its semester from the server in `server/`, so start that first, from the repo root:

```bash
npm run server          # installs, then listens on port 3000
```

Then start the client as above. In development the client works out the server's address by itself: it reuses the address of the computer running Expo, with port 3000, so a phone needs no setup as long as it is on the same network as the computer.

To point at a different server, set `EXPO_PUBLIC_API_URL`, for example in `client/.env.local` (git ignores it):

```
EXPO_PUBLIC_API_URL=http://192.168.1.20:3000
```

Restart with `npx expo start -c` after changing it, because Expo copies `EXPO_PUBLIC_` variables into the app when it builds the bundle. A release build must have this set. It never falls back to localhost.

If the server cannot be reached, the app shows an error screen with the address it tried and a **Try again** button.

Signing in needs an account on that server (US-20). Tap **New here? Create an account** on Log in to make one. How the phone and the server agree on signing in is in [LOGIN_DESIGN.md](design/LOGIN_DESIGN.md).

### Without the server

Set `EXPO_PUBLIC_USE_FIXTURE=1` (also in `client/.env.local`) to run on the hard-coded semester in `data/semester.ts` instead. This is a manual switch. The app never falls back to the fixture by itself, so a server that is down always shows. With no server there are no accounts either, so in this mode any email and password open the app, and a note under the Log in form says so.

---

## The shape

Three layers, and data only ever flows one direction:

```
data/semester.ts     the hardcoded fixture — one fake student's semester
       ↓
lib/*.ts             pure functions — arithmetic over that data
       ↓
app/*.tsx            screens — draw what the functions return
```

`lib/` never imports from `app/`. It does not know React exists. That is why it is easy to test and why it survived when real data replaced the fixture.

Since Sprint 3 the semester comes from the server, not from `data/semester.ts`. The only code that talks to the server is `lib/api.ts`, and the only code that decides when to ask is the provider in `state/semester-store.tsx`. Nothing in `lib/` or the screens changed.

---

## Every file

### `src/lib/types.ts`

The entire data model: `Task`, `Course`, `Semester`, plus two small result types. About 60 lines, mostly comments.

Start here. Everything else assumes you have read it.

Two fields deserve a note:

- **`estimatedHours: number | null`** — `null` means nobody has estimated it yet, which is different from zero. Several functions branch on this.
- **`spreadWeeks?: number`** — a 12-hour project with `spreadWeeks: 3` puts 4 hours in each of the three weeks up to its due week. Without this, a big project looks like it happens entirely on its due date.

### Semester length (#320)

A semester can be any length from 1 to 30 weeks (`MIN_SEMESTER_WEEKS`, `MAX_SEMESTER_WEEKS`); 15 (`WEEKS_IN_SEMESTER`) until the student says otherwise. The server keeps it per student in `student_settings.semester_weeks` (`server/db/migration_320_semester_weeks.sql`, which also raises the database's week checks on tasks, week hours and Moodle imports from 15 to 30) and sends it as `semesterWeeks` with the semester. `weeksIn(semester)` in `types.ts` is how the app reads it, and every place that counted 15 takes it: the Forecast's bars (`weeklyLoad`), a week's list (`assignmentsInWeek`, so the bar and the list agree), the wall advice, course spikes, "Week 3 of 12" (`WeekChip`'s `of`), the week checks on drafts, task edits and the syllabus scanner, the current week (`currentWeekFrom`), the Moodle import and the AI reading (the app sends `weeks` with the syllabus). On the server, `getSemesterWeeks` gives each route the student's length, and `PATCH /semester` takes `semesterWeeks`. The student sets it in Settings, under the start date, and on welcome step 2, with the hours picker in weeks (`WEEKS_MEASURE`, quick picks 10, 14, 15 and 16). Shortening a semester keeps every assignment: work due after the new end (`afterSemester`) is left off the Forecast, and This week and its details say "After the semester". Settings says how many assignments that will be before saving. `workSpan` without a length counts any week up to 30, so start-week planning works in a long semester.

### `src/lib/workload.ts`

All functions are pure. `weeklyLoad` and `assignmentsInWeek` both use `workSpan`, so the bars and the per-week lists cannot disagree.

| Function | In | Out |
|----------|-----|-----|
| `weeklyLoad` | tasks | 15 `{ week, hours }` entries |
| `detectCrunch` | those loads + capacity | the runs of weeks that are over capacity |
| `startBy` | one task + capacity | which week to start it |
| `loadBand` | hours + capacity | `calm`, `moderate` or `heavy` |
| `hoursInWeek` | loads + week | the hours in that week, or 0 |
| `nextWall` | loads + capacity + current week | the first week (this one included) over capacity, or `null` |
| `wholeHours` | hours | hours rounded up for display |
| `exactHours` | hours | hours to one decimal, for the parts that add up to a week |
| `hoursLabel` | hours | "1 hr", "2.5 hrs": the amount with the right unit |
| `plannedStart` | one task + capacity | the week to begin it: the earlier of where its work is spread from and `startBy` |
| `workSpan` | one task | the weeks its hours land in, and how many each week (null if it adds nothing to the forecast) |
| `assignmentsInWeek` | tasks + week | the assignments landing in that week with their share, biggest first |
| `recommendStart` | tasks + wall week + capacity | the assignment to start, and the week to start it (US-15) |
| `crunchPeriodAt` | loads + capacity + week | the run of over-capacity weeks containing that week |

**`loadBand` decides the colour of every bar.** Calm is at or below two-thirds of capacity, moderate is above that up to and including capacity, heavy is over capacity. `theme.ts` only maps a band to a colour.

**`weeklyLoad` only counts work that is not done.** That one line is the reward loop: finishing something takes its hours out of the forecast, so the bars get shorter. Nothing else in the app implements "reward."

**`detectCrunch` merges consecutive over-capacity weeks into one window**, because weeks 12, 13 and 14 all being bad is one problem, not three. A week exactly at capacity is not a crunch — it fits, barely.

### `src/lib/estimate.ts`

`parseEstimate` turns what the student typed into a value to store: a positive number up to 100, blank for "not estimated yet" (`null`), or invalid. It is separate from the editor so the rules can be tested without rendering anything.

### `src/lib/inputs.ts`

US-24: processing what the student hands over. Three steps, each pure, and nothing here touches the screens yet.

| Function | Does |
|----------|------|
| `scanSyllabus` | reads assignments out of syllabus **text**, one per line: `Week 7: Midterm 1 (8 hours)`. A line needs a week from 1 to 15 and a title; hours come from a trailing `(N hours)` only when they are a usable estimate. Lines it cannot read are returned in `skipped`, never dropped silently. A week range like `Week 5-7` is skipped rather than guessed at Usability test 2: a line may instead start with a date (`January 28: Homework due`, `Feb. 3 - Quiz`, `1/28: Lab`, `2/3/27 Quiz`), placed in its week from the semester start date (Monday to Sunday, like the rest of the app). With no start date, or a date outside the semester, the line goes to "Couldn't read" rather than a wrong week. A date with no year is in the start date's year, or the next year when that would be more than two weeks before the semester began. |
| `crowdEstimate` | the **median** of other students' reported hours, or `null` below `MIN_CROWD_REPORTS` (3) usable reports. Zero, negative, non-finite and over-100 reports do not count. Median rather than mean so one exaggerated report cannot drag it |
| `applyCrowdEstimates` | fills tasks that have **no** estimate from `crowdEstimate`, matching on course and title (ignoring case and spacing). A student's own estimate is never replaced |
| `processInputs` | scans each syllabus, adds only assignments the semester does not already have (so processing twice cannot double the workload), applies crowd estimates, then runs `weeklyLoad` and `detectCrunch` over the result |

`scanLine` removes leading separators and calendar date lists such as "Sept 29, Oct 1" from scanner titles without changing the week or inventing an empty title. This cleanup is only for the simple scanner, not AI readings.

A syllabus PDF is turned into text by the server's `POST /syllabus/text` (called through `extractSyllabusText` in `lib/api.ts`), and that text is what `scanSyllabus` reads. Reading photos and scanned PDFs, and matching reports to assignments any way other than course and title, are later work.

### `src/lib/review.ts`

US-30. `toDraft` turns a scanned assignment into the text in its edit boxes, and `checkDraft` checks one reviewed assignment: a title, a whole-number week from 1 to 15, and hours that `parseEstimate` accepts (blank means no estimate). It returns the first problem as a message the student can read.

`fromReading` (issue #145) does the same for an assignment the AI read. A week or hours the AI did not find stay blank, never guessed: a blank week is a problem the student has to fill in (`checkDraft` refuses it), and blank hours are allowed.

`courseMentioned` matches whole course codes with spaces, hyphens or no gap, ignoring case. It warns only when exactly one other course is mentioned and the chosen course is not.

`namedCourse` (#318) builds on it for the syllabus screen's "Which course is this syllabus for?", asked first, right under Find assignments, with the banner, count and list held back until it is answered. The answer is one tap (Use a course the student has, Join one the catalog has exactly, or Keep the chosen one; Add opens the catalog search when it has none) and is confirmed above the list: "CS 262 added to your semester." or "These assignments go in CS 336." When the answer moved away from a course that still has no assignments (usability test 2: CS 336 joined first, then a CS 262 syllabus), a quiet **Remove CS 336 from your semester** ("It has no assignments yet.") leaves it with the store's `removeCourse` (`POST /courses/:id/leave`) and says "CS 336 removed."; it is never offered once that course has work, and a failed removal says so and keeps the course. **Add another syllabus** shows the normal screen: the first-course steps and their "added" note belong to that first syllabus only, and go when that course is removed. The list then uses `ImportReview`'s compact rows, with Review one by one for the full cards, and a possible duplicate waits for Remove or Keep both, as in a Moodle import. `namedCourse` picks the course: one of the student's own courses first, otherwise the code written most often (counted once more in the opening lines, and needing a score of 2), as long as the chosen course's code is not written at all. Codes right after Room, Office, Hall or Building are skipped. It returns the code and the student's course with that code, or null when they have none, so the screen offers Use or Add beside Keep.

`isDuplicate` checks the chosen course, a trimmed case-insensitive title and a nonblank matching week against existing semester tasks. Its hint updates as the student edits and never blocks Add or skips a task.

### `src/lib/pick-pdf.ts`

US-29. `pickPdf` opens the system file picker for PDFs only (expo-document-picker) and returns the file's bytes as a Blob, or null if the student cancels. On the web the picker hands back a File; on a phone it reads the local file URI with fetch.


### `src/lib/tasks.ts`

| Function | Does |
|----------|------|
| `rankThisWeek` | sorts outstanding work: overdue first, then soonest due, then the bigger job, then alphabetically so the order is stable |
| `groupThisWeek` | the This week screen's groups: Overdue, Due this week, Next week. Empty groups and work due later are left out |
| `comingUp` | the next few assignments, ordered by when the work needs to *start* rather than when it is due |
| `startsNow` | whether to flag "start now": not yet due, but the week to begin it has arrived. Never true for work already due, or the flag would mean nothing |
| `absencesRemaining` | `null` when a course has no attendance policy, which is not the same as a policy of zero |
| `attendanceStatus` | the chip text and tone: "no policy", "0 left", "1 absence", "3 absences" |

`startPhrase(task)` chooses wording only: exams start with "Start studying for",
reading with "Start reading", and every other category or no category with "Start
working on". The title is kept, and the action card appends the existing now or week
timing. It does not change scheduling or workload calculations.

The last tiebreaker in `rankThisWeek` exists so tests do not depend on array order.

### `src/lib/difficulty.ts`

`courseSpikes` calculates each course's demanding weeks from the same `weeklyLoad` forecast used by the semester chart. A week is a spike when that course alone needs more than `SPIKE_SHARE`, currently 30%, of the student's weekly capacity. Exactly 30% is not a spike.

On the fixture, 30% gives CS 262, PHIL 153 and STAT 243 two spike weeks each, CS 336 four, and the exam-heavy MATH 251 six, so every course shows some spikes without most weeks being flagged. Completed work and work without an estimate do not count, and multi-week projects stay spread across their work span.

`upcomingSpikes` turns those summaries into at most three heads-up notices. It includes the current week and the following three weeks, then sorts nearest first. `busyCourseCount(notices)` counts the courses those notices cover, each once, for the Heads up line ("2 courses get busy in the next 3 weeks"). All three are pure and use only the semester already returned by `GET /semester`, so this feature needs no new endpoint.

### `src/lib/categories.ts`

The six assignment categories (exam, project, problem set, reading, writing, lab / homework) with each one's label and two-letter tile. The set is fixed on purpose, so colour keeps its meaning. A task with no `category` is not an error: it gets a neutral tile with no letters.

### `src/lib/reminders.ts`, `src/lib/notifications.ts`, `src/components/StartReminders.tsx`

#250. A reminder at 9 am on the Monday of the week a big assignment should start, scheduled by the phone itself, so it arrives with the app closed and needs no server. `planStartReminders` (`lib/reminders.ts`) decides what to schedule: one reminder for each unfinished assignment that `earlierStart` says should start before its due week, using each week's own hours like the Forecast. Week 1's Monday comes from the semester start date (#259), or is counted back from the current week when there is none. Mondays that have already passed are skipped, and at most 64 are kept, soonest first, because that is the most iOS holds. It is all local time. `syncStartReminders` (`lib/notifications.ts`) asks for permission only when there is something to remind about, and never again after a no. It cancels the app's scheduled reminders, then schedules them all again; on Android they arrive on a "Start reminders" channel. `StartReminders` sits inside `SemesterProvider` in `_layout.tsx`, draws nothing, and syncs whenever the work, hours or start date change. When it goes away on log-out, it clears the reminders. None of this runs on the web. `src/testing/jest-setup.ts` gives every test a quiet stand-in for `expo-notifications`.

### `src/lib/api.ts`

The one place the app talks to the server. `fetchSemester()` does a `GET /semester` and returns a `Semester`, or rejects with a message a person can read. It turns the three ways a request can go wrong into three messages:

- **The server cannot be reached.** `fetch` rejects, and we say `Could not reach the server at <address>`.
- **The server answers with an error.** `fetch` does not reject on a 404 or 500, so we check `response.ok` ourselves and say `The server answered 500`.
- **The data is the wrong shape.** The parsed body is typed `unknown` and passed through `isSemester`, a type guard that checks the top-level fields. If it fails we say `The server sent invalid semester data`. The check is shallow on purpose: it catches a wrong URL or a server that answered with something else, not every field of every task.

`extractSyllabusText(pdf)` does a `POST /syllabus/text` with a PDF and returns its text, one line per line of the PDF, for the syllabus scanner. When the server refuses the PDF (scanned, locked, damaged, too big) it rejects with the server's own message, because that message tells the student what to do. Its tests are in `src/lib/syllabus-api.test.ts`.

`resolveBaseUrl` decides the address and is separate so it can be tested without Expo: `EXPO_PUBLIC_API_URL` if set, otherwise (development only) the Expo computer's address with port 3000, otherwise an error. `isObject` returns `value is Record<string, unknown>`, which tells TypeScript the value is an object whose fields we know nothing about yet, so the checks can read `value.label` and test its type.

`addTasks` posts reviewed assignments to POST /tasks and returns them with their new ids, or rejects with the server's message.

`saveWeeklyCapacity(hours)` sends new weekly hours to PATCH /semester (US-32) and returns the hours the server kept, or rejects with the server's message. Its tests are in `src/lib/save-capacity-api.test.ts`.

`saveWeekHours(week, hours)` gives one week its own hours, or clears them with `null`, through PATCH /semester/weeks/:week (#148), and returns every week the server holds with its own hours. Its tests are in `src/lib/save-week-hours-api.test.ts`.

`addReview` posts how long a finished assignment took to POST /courses/:id/reviews (US-23) and returns the stored review, or rejects with the server's message.

`getAiStatus()` asks `GET /ai/status` whether the server has an AI (issue #145). It never throws: any problem counts as "no", so the app uses its simple scanner. `readSyllabusWithAi(text)` posts the text to `POST /ai/syllabus` and returns what the AI read, already checked by the server (`AiReading`). It takes about 30 seconds, and it rejects with the server's own message when it refuses.

`fetchCheckinQuestion()` asks `GET /checkin` for the check-in question on the Forecast tab (#155) and returns `{ courseId, code, text, reason }`, or `null` when there is nothing to ask (no AI on the server, or every course was answered recently). `answerCheckin(courseId, answer, changes?)` posts the student's answer (`on-schedule`, `changed` or `none-of-these`) to `POST /checkin`, with the new weeks and hours for `changed`, and returns the tasks as the server saved them. Both reject with the server's message when it refuses. Tests: `src/lib/checkin-api.test.ts`.

Every request goes through one helper, `send`, which adds the session (US-20) and turns an unreachable server into `Could not reach the server at <address>`. The session registers itself with `setRequestAuth` while the app is signed in with the server: on a phone that adds the saved cookie by hand with `credentials: 'omit'`, and on the web it lets the browser send its own cookie with `credentials: 'include'`. When the server answers `401`, `send` tells the session, which goes back to Log in, and rejects with `SESSION_ENDED_MESSAGE`. With nothing registered (sample-data mode and most tests), requests go out as they did before accounts.

### `src/lib/auth.ts`, `src/lib/auth-client.ts`

Signing in (US-20), as [LOGIN_DESIGN.md](design/LOGIN_DESIGN.md) sets out. `auth.ts` holds the rules and does not import Better Auth, so they are tested without a phone or a server. An `Auth` can sign in, sign up, log out, say what each request should carry, and (optionally) `restore` a session kept from last time. There are three:

- `createServerAuth(client, ...)` uses Better Auth's client. A login refusal with 401 or Better Auth's invalid-email-or-password message/code uses "That email and password don't match. Check your email for typos, or create an account." Sign-up refusals and other errors keep the server's own message, with the existing fallback for a missing message, and no connection says `Could not reach the server at <address>. Check your connection and try again.` When the app opens with no connection but a saved session, the student stays signed in; if that session has ended, the first request answers 401 and sends them back to Log in. Log out never fails on the phone: Better Auth's Expo plugin wipes the saved session before it even sends the request.
- `localAuth` is sample-data mode: any email and password, nothing kept.
- `unavailableAuth(reason)` is for a release build with no server address: the app still opens, and every attempt to sign in says why.

`auth-client.ts` is the only file that imports Better Auth. `createCrunchWeekAuthClient` sets up `createAuthClient` with the Expo plugin (`scheme` and `storagePrefix` both `crunchweek`, SecureStore for storage), and `serverAuth()` makes the one the app uses, once, so every screen shares the session. One thing differs from the design's example: in Better Auth 1.7.21 `getCookie()` returns a promise, so it is awaited.

The Expo client also needs `expo-network`, installed with `npx expo install expo-network` to match the Expo SDK. Better Auth's online manager loads it when session state changes, including logout; without it the phone can clear its local cookie while failing to end the server session. The dependency test explicitly resolves `expo-constants`, `expo-linking`, `expo-network` and `expo-secure-store`, and the logout test verifies that a previously valid cookie no longer has a server session with no error reported.

The plugin only loads `expo-web-browser` for a redirect sign-in or social account link. Our email/password sign-in, sign-up, logout, cookie reading and session refresh do not use that branch, so it is not added for those flows.

Ordinary API responses also carry cookie renewals. `SessionProvider` gives `api.ts` the auth response handler, and the phone stores matching `Set-Cookie` headers with the Expo adapter and parser; a response for a session that was logged out or replaced is ignored. Web requests leave cookie storage to the browser. No extra refresh request is needed.

### `src/data/semester.ts`

One fake student, five courses, 36 tasks. Every task has a category, and one (the discussion post) has no estimate on purpose so the "Add estimate" path can be seen. Everything the app displays comes from here.

This file is the shape of what syllabus intake and the calendar subscription will produce in phase 2. When real data arrives, this file goes away and nothing else has to change.

The app no longer reads this file by default. It is kept as the offline option behind `EXPO_PUBLIC_USE_FIXTURE=1`, and the server's seed data is a copy of it.

### `src/state/semester-store.tsx`

Plain React context holding the one semester, plus `toggleDone(taskId)` and `saveTask(taskId, change)` (US-44). Both go through one `changeTask` helper, and both change the forecast because the forecast is computed from the tasks. `saveTask` saves a task's hours, due week or description (#310) first (on the server, PATCH /tasks/:id through `updateTask` in `api.ts`; with no server, on the device) and then uses what was kept; if the save rejects, nothing changes. It replaced `setEstimate`, which only changed the phone's copy, so **Add estimate** on a row is now saved on the server too.

It exists for one reason: marking a task done on the week screen has to change the forecast on the semester screen. Two screens, one source of truth.

No state library. If you know `useState` and `useContext`, you know this file.

`SemesterProvider` takes an optional `initial` prop, and that decides where the semester comes from:

- **`initial` given:** use it as is. Tests do this, and so does the fixture switch in `_layout.tsx`. The server is never called.
- **`initial` not given:** `SemesterFromServer` calls `fetchSemester()`, shows `LoadingView` while it waits, shows `ErrorView` if it fails, and on success hands the semester to `SemesterState`.

`SemesterState` holds the shared semester and its updates. Initial loading stays in `SemesterFromServer`.

Issue #240: `toggleDone` saves `{ done }` through the same `saveTask`/`persistTask` path before changing local state. The task API accepts and validates boolean `done`, and the store adopts the value returned by the server. Failures reject without changing the semester; callers show the error. Repeated taps for one task share its pending save. Undo follows the same path. Fixture mode uses the on-device persistence adapter.

`addTasks` appends tasks the server has already saved (US-30).

`fromServer` is true when the semester came from the server and false with `initial` (tests and the fixture switch), so a screen only calls the server when there is one (#155). `replaceTasks(tasks)` puts in tasks the server has just changed, matched by id, so the forecast redraws from what was saved.

`setWeeklyCapacity(hours)` changes the hours the student has each week (US-32). It keeps them first and only then changes the semester, so the forecast never shows hours that were not kept; if keeping them fails, it rejects and nothing changes. Where they are kept depends on where the semester came from: from the server, `saveWeeklyCapacity` saves them there; with `initial` (tests and the fixture switch), they stay on the device.

`loadSample()` replaces the whole shared semester after the server accepts the sample. `loadingSample` and `sampleError` are shared across tabs, and a pending request blocks duplicate taps. `canLoadSample` is false with `initial`, where loading a sample is a no-op and the button is hidden.

`loadSampleSemester()` in `api.ts` sends POST /semester/sample without a body. On 409 it fetches the existing semester instead. Other failures preserve the server message and leave the current semester untouched.

`clearSample()` (#262) takes the sample back out. Like `removeCourse`, it waits for the server and then replaces the semester with the one the server returns; if that fails, it rejects and nothing changes. `canClearSample` is false with `initial`, where the sample is all there is. `clearSampleSemester()` in `api.ts` sends POST /semester/sample/clear; on 409 (already cleared) it fetches the saved semester instead.

### `src/components/SampleBanner.tsx` and `src/lib/sample.ts`

`SampleBanner` sits under the header on Forecast, This week and Courses while the semester holds any sample task (`hasSample` in `lib/sample.ts`, which compares task ids with the sample in `src/data/semester.ts`). It says the semester is the sample and offers Clear sample, which asks first through `confirmAction`. A failure shows the server's message under the button. Tests: `src/__tests__/clear-sample.test.tsx` and `src/lib/clear-sample-api.test.ts`.

### `src/components/EmptyState.tsx`

`EmptyState` pairs a title and a sentence with actions. `EmptyAction` provides an accessible busy button. `EmptySemesterScreen` shares the sample action and error across Forecast, This week and Courses when there are no courses, replacing their figures and empty sections. #316 gave each its own `headline`, one sentence and an `example` picture (`ForecastSketch` with `example`, or `WeekSketch` and `CoursesSketch` from `EmptySketches.tsx`), each marked "Example" and hidden from screen readers. The ways to start are `ChoiceTile`s, the same as welcome step 4: Link Moodle calendar (filled, "Fastest"), Add a course, Add a syllabus, Try a sample semester. While the sample loads its tile shows Loading sample semester and the others wait (`disabled`). Syllabus uses `EmptyState` to explain that a course comes first and offers Go to Courses instead of an empty picker. It does not request AI availability without a course.

### `src/state/session.tsx`

Who is signed in (US-20), in a React context: `checking` (still looking for a saved session), `signedIn`, `email`, `notice` (why the student was sent back to Log in, such as a session that ended), `signIn(email, password)`, `signUp(name, email, password)` and `signOut()`. `signIn` and `signUp` resolve to the message to show, or to null once signed in. The `auth` prop says how: the root layout passes `serverAuth()`, or `localAuth` in sample-data mode, which is also the default, so tests need nothing. While signed in with the server, the provider registers the session with `api.ts`, in a layout effect so it is in place before the semester's first request. `useSession()` is for screens that need a session (Log in, the root layout). `useOptionalSession()` returns null outside a `SessionProvider`, so `LogOutButton` simply draws nothing when a screen is shown on its own in tests.
`newAccount` is true right after `signUp` succeeds (never after `signIn` or a kept session), until `welcomed()` says the welcome has been opened (US-47).

For #239, `restartSignUp()` retains the current email in a temporary `signUpEmail`, signs out and lets the protected navigator open the fresh Create account form. Normal sign-out and a successful sign-in/sign-up clear that prefill. No password or name is retained, and no server account is deleted.

### Touch targets (#242)

`theme.touchTarget` supplies a 44 by 44 point minimum visible area. Weekly and one-week hours Change, Save, Cancel and reset controls use it; both hours inputs are at least 44 points high. Help and Log out keep their existing symbols in centered 44-point boxes, replacing invisible hit padding. Small estimate, calendar, check-in, reminder, course-removal, welcome and review actions share the same minimum. Wording, colors and behavior do not change.

The audit also checked the existing full-width course cards, primary form buttons, summary rows, welcome/empty-state actions, login controls, draft Remove and the 56-point tab bar; their existing dimensions already meet the minimum. Completed-task undo keeps its 30-point icon plus 10 points of hit padding. TaskRow changes are limited to its open area and inline Undo; the done control and assignment-details screen belong to #240 and are not changed here. WeekStrip bars remain excluded pending #249.

`src/__tests__/touch-targets.test.tsx` has three tests that failed before the change: visible Help/Log out boxes, weekly-hours controls, and one-week controls (including reset). They assert real style dimensions rather than counting hit padding as visible growth.

### `src/components/WeekStrip.tsx`

The bar chart. Fifteen bars, height proportional to projected hours, colour from `loadColor` in `theme.ts`, and a dashed line at the student's capacity so "over the line" is literal. #241 makes the plot 140 points high with a left hours scale and 0.5-point gridlines. Tick steps are 5 hours for a peak up to 20, 10 up to 100, and wider above that so there are never more than ten, stopping at or below the actual peak: the maximum of workloads and weekly/per-week capacities is not rounded, so ticks and bars retain the same exact scale. The selected bar has a whole-hours label above it; the label is wider than one bar, so it sits above the taller of its neighbours and takes no taps.

Capacity segments are drawn after and above bars with filled 1.5-point dashes in `theme.muted`, not a one-sided dashed border that can disappear on iOS. They ignore pointer events, preserve per-week steps, and label the weekly number at the right. Decorative scale/labels are hidden from screen readers on both platforms (`accessibilityElementsHidden` for iOS, `importantForAccessibility` for Android); existing bar labels remain unchanged. The chart-fit/scrolling decision (#249) and colors are not changed.

Each bar is a button with `testID="week-bar-N"` and an accessibility label naming its week and hours. Tapping it selects that week (`onSelectWeek`). The selected week's bar is outlined, starting with the current week, and the current week's axis number is in the accent colour, with "Now" (`testID="week-now"`) under it so colour is not the only signal (US-46). The next week over capacity (`wallWeek`) is numbered in the warning colour.

Under the bars, one line names the capacity ("Dashed line: 15 hours a week, for every week"). When the screen passes `onSaveCapacity`, as Forecast does, that line is a `CapacityEditor` with a **Change hours a week** button, so the student can change it.

### `src/components/WeekFigures.tsx`

The two figures above the strip: hours landing this week against hours available, and which week is the next wall (or "none"). Both have accessibility labels.

### `src/components/WallCard.tsx`

The one place on Forecast that tells the student what to do, and the only solid-colour card in the app, so it reads as the thing to act on. It leads with the action ("Start Midterm 1 in week 5.", or "now" when that week has arrived) and the hours it takes, then says why: the next week over capacity with both figures, and how long the heavy stretch lasts ("Weeks 6–7 are over capacity"). The recommendation headline is an underlined link with a chevron that opens that assignment via `onOpenTask(id)` (#245). A **Plan this week** button opens This week. When nothing is over capacity it is a quiet white card that says so.

### `src/components/WeekDetail.tsx`

The assignments behind the selected week, each with the hours it puts into that week. It answers "why is this bar tall?". Forecast passes a `footer`: the `WeekHoursEditor` for that week (#148). Issue #245 adds an accent Start in week n / Start now line for unfinished estimated tasks whose planned start precedes their due week. Rows open the assignment details through `onOpenTask(id)` and have a minimum height of 44 points. Forecast supplies currentWeek and its capacityByWeek source; start guidance uses the task due week capacity.

### `src/components/WeekHoursEditor.tsx`

#241 adds polite success feedback after saving or clearing a week's hours, followed by `onSaved`. Android reads it through `accessibilityLiveRegion`; on iOS, where that prop does nothing, it is said to VoiceOver with `AccessibilityInfo.announceForAccessibilityWithOptions` (queued), only after the same check that skips stale saves. Forecast measures the chart card's y position and uses a ScrollView ref to bring it back into view after dismissing the keyboard. Failed or unchanged saves do not announce success or scroll. Selecting another week clears the message, including when an older save finishes later. `forecast-hours-scale.test.tsx` covers scale geometry at four peaks, line layering/taps, selected-value rounding, set/clear feedback, failed/stale saves and the measured scroll callback, plus the review follow-ups: hidden from VoiceOver, the label clear of taller neighbours, ticks over 100 hours, and the VoiceOver announcement on iOS (said for set and clear, never for a failed, stale or closed save, and left to the live region on Android) (20 tests).

#148, the follow-up to US-32. Right under a tapped week's header (`WeekDetail`'s `hoursControls`): "Week 6: 15 h" beside "Every week: 15 h", and a **Change hours for week 6** button; a week with its own hours shows "Week 6 only: 30 h" and **Go back to 15 hours a week** under the button. #354 made Change a real button with an icon after usability test 2, where a participant asked to change one week changed an assignment's hours instead. A save flashes `SavedNote` for `SAVED_MS`; a screen reader hears the whole message through its `label`. The button opens "Hours for week 6 only", which says the other weeks stay at the hours a week; Save checks them with `parseWeeklyHours` (whole hours, 1 to 80). Typing the hours a week clears the week's own hours instead of saving a copy of it, and hours that would change nothing are not saved. It calls `onSave` (the store's `setWeekHours`), which saves first; if that rejects, it says "Could not save. Week 6 still has 15 hours." and nothing moves.


### `src/lib/hours-words.ts`

#354: every label for the hours a student sets aside, in one place (`HOURS_WORDS`). "Hours a week" is the dashed line, the same for every week (Settings, the welcome step, the line under the chart, `CapacityEditor`); "hours for week N" is one week's own hours (`WeekHoursEditor`). An assignment's number stays "Estimated hours". The two Change buttons are never worded the same; `hours-words.test.tsx` checks that.

### `src/lib/week-bar-hint.ts`

#354: whether the student has opened a week on Forecast yet, kept on the device (SecureStore on phones, the browser's storage on the web) and read synchronously so the hint never flashes. Forecast passes `hint` to `WeekStrip` until the first bar is tapped. If storage cannot be read the hint shows; if saving fails it only comes back next visit.
### `src/components/EstimateEditor.tsx`

An **Add estimate** link for a task that has no estimate. Saving runs the text through `parseEstimate`; invalid text shows an error and saves nothing. Otherwise it waits for `onSave` (the store's `saveTask`, US-44): the box closes when it resolves, and if it rejects the box stays open with the hours typed and "Could not save. Try again." Once a task has an estimate the link goes away. A task with no estimate stays in the list and contributes nothing to the forecast until it has one.

### `src/components/CapacityEditor.tsx`, `src/lib/capacity.ts`

`capacityByWeek(semester)` (#148) returns the hours the student has in each week: a week's own hours (`semester.weekHours`) where they set some, the weekly number everywhere else. `ownWeekHours(semester, week)` is a week's own hours or null. The calculations take a `Capacity` (`lib/workload.ts`): one number for every week, or a function of the week, read with `capacityIn`. `detectCrunch`, `nextWall`, `crunchPeriodAt` and `courseSpikes` use each week's own hours, and so do the strip's line and bar colours, the load pill and "/ N hrs" for this week, the action card's "You've allocated N" and the notices on Courses. `plannedStart` (when to begin a long task) still uses the weekly number, as a steady rate. Tests: `src/lib/week-hours.test.ts` and `src/__tests__/week-hours.test.tsx`.

US-32. The line under the week strip with **Change** beside it. Change opens a box with the current hours, and **Save** runs the text through `parseWeeklyHours` (`lib/capacity.ts`): whole hours from `MIN_WEEKLY_HOURS` (1) to `MAX_WEEKLY_HOURS` (80), the same range PATCH /semester accepts. Invalid text shows a message and keeps nothing; the same hours again just close the box. Otherwise it calls `onSave` (the store's `setWeeklyCapacity`) and closes when that resolves. If it rejects, the box stays open with "Could not save. Your hours are still N." Nothing on screen moves until Save.

### `src/components/TaskRow.tsx`

One assignment as a row on the This week screen: category tile, title, details (course, hours or "Add estimate", "Was week N", "start now") and a labelled check-icon **Done** pill (minimum 44 points high, about 76 wide, no shrinking). Its outline/text/icon use the accent colour on the surface; `markedDone` fills it with accent and uses white text/icon. The pill has `accessibilityRole="checkbox"` and a label naming the work it completes.

US-44: given `onOpen`, tapping the tile or the words opens the task's details (`app/task/[id].tsx`), and a › after the title says so. The bigger area is `accessible={false}`, so screen readers reach the same action through the title (a button named "Midterm, MATH 251") and can still reach **Add estimate** and **Undo** on their own. The Done pill is outside it. Its checkbox role, checked state, labels and hints stay the same; it is disabled while that task is being saved.

### `src/app/task/[id].tsx`, `src/lib/task-edit.ts`

US-44 (#159). An assignment's details: its title, course, due week (with "overdue" when it is past and not done), the weeks a long task is worked on, its kind, whether it is done, and its hours. One card changes the due week and hours with one **Save**; the title is left out for now. `checkTaskEdit` (`lib/task-edit.ts`) checks them with the server's rules (week 1 to 15, hours more than 0 and up to 100 or blank) and returns only the fields that changed, so nothing is sent when nothing changed. Saving goes through the store's `saveTask`; if it fails, the screen says "Could not save, so nothing has changed." with the reason. The course and kind are not editable.

US-45: with `markedDone`, the row stays where it is but looks finished: the title is struck through, the pill is filled, "Marked done" and an **Undo** link show under the details, and tapping the pill or Undo calls `onUndo`.

Issue #245 adds a Start fact immediately after Due and a muted explanation below the facts card. Shared `earlierStart` in `lib/tasks.ts` calls the existing `plannedStart` and returns null for done tasks, missing estimates, or a start at the due week. Start uses Now at or before the current week, and wholeHours for the explanation. Both details and Forecast week lists use capacityByWeek at the task due week; the recommendation uses the same source at its wall week. The planning functions themselves are unchanged.

Issue #240 adds a full-width completion button below the details facts: **Mark as done** (filled accent) or **Mark as not done** (outline), at least 44 points high. Both save through `toggleDone`, update Status only after success, keep the screen open and report a failed save without changing the task. Marking done opens `HoursReview` inline below the button; successful Save or Skip closes the question. Overdue tasks use the same behavior. The existing due-week/hours editor is unchanged.

### `src/components/CompletedTasks.tsx`

The finished work on the This week screen (US-31). It draws one "Completed (n)" line, closed by default, and nothing at all when no task is done. Opening the line lists each finished task with a filled tick, and tapping it calls `onUndo` (the store's `toggleDone`), which puts the task back in the This week list and its hours back in the forecast. The circle has `accessibilityRole="checkbox"`, checked, with a label naming the task.

### `src/components/HoursReview.tsx`

US-23. The card This week shows when a task is ticked done: "How long did it take you?" with an hours box, Save, and Skip. The hours are checked with `parseEstimate` (more than 0, up to 100) before anything is sent, then stored with `addReview`, which the server saves in the `reviews` table. A thank-you replaces the box once saved; the server's message is shown if saving fails.

The optional `closeOnSave` is used by assignment details to close only the inline question after a successful Save. Its default is false: the This week row still shows thanks and then Close, and Skip still closes without saving.

### `src/app/calendar.tsx`

US-49 (#165), updated for #263 and #318. Events from the saved Moodle calendar are reviewed before adding, in two steps (`ImportStepHeader`). Step 1 is one `CourseChoiceCard` per Moodle course: a unique server match is shared across the group and shown as Matched; conflicting matches ask for one explicit choice; events without a Moodle course stay independent and start skipped. **Next: assignments** waits until every course has a choice and says how many are left. Step 2 is `ImportReview`: the assignments grouped by the course they go in, each course collapsed to its count until opened, with compact rows (title, week, an hours box, remove) and "Show N more" past six. A possible duplicate is something to check: its notice says what it matches with **Remove** and **Keep both**, its course shows "1 to check", and **Add all N assignments** waits until it is settled. **Review one by one** shows every assignment on the full `DraftCard` instead, and **Back to courses** (under the step label) keeps every choice. `checkDraft` still checks every row on Add; problems open their course and show on the row.

**Add a course** opens the shared `CoursePicker` inline, prefilled with a catalog query such as CS 336 for CS336-A FA26. Joining or creating saves that course through the existing APIs, adds it to the semester store and places all events in that group. A duplicate-code create response still requires an explicit Join. Course saves are locked against double taps; import, editing and removal wait until a pending course save settles. Failed course saves leave the events under review and show a retryable error.

**Skip** on a course card excludes all its pending events, without enrolling or importing them; tapping it again takes the skip back with edited drafts intact. This choice belongs to the current review; it does not permanently mute future Moodle events, and step 2 lists what was skipped. Removing a single event is different: that event is still sent as skipped and not offered again (#254). No task is imported until **Add all**. Calendar events carry no hours, so estimates are optional. Existing outside-semester/imported-event summaries, description enrichment, deadline changes and all-or-nothing task validation keep their behavior. Course creation/enrollment is separate from task import and is saved when the student confirms Join or Save course.

<img src="design/ui/screenshots/263-calendar-courses.png" alt="Moodle review with a single course choice for the two CS336 assignments, an add-course action and a skip-course action" width="200">

### `src/components/CoursePicker.tsx`, `src/components/CourseChoiceCard.tsx`, `src/components/ImportReview.tsx`, `src/lib/calendar-courses.ts`

`CoursePicker` is the catalog search/join/create flow shared by Add a course, Moodle review, and the first course step in Add a Syllabus. It reports saved courses through `onAdded`, accepts an initial query and reports pending saves to its parent. Search cancellation/version checks, duplicate-code confirmation and mounted guards remain in the shared component. Results not yet joined have an outlined Join button. An enrolled course instead shows a quiet check icon and Joined status, with no Join action or separate Already yours line, including exact matches in the create form. Create starts as the secondary Not listed? Create it action; an empty search result instead names the missing code and offers a named Create action as the primary action. The create form labels Course code and explains that classmates can find it; limits appear as server errors rather than permanent fine print. Add a course keeps its sample-mode guard and navigation behavior.

`CourseChoiceCard` (#318) is one Moodle course in step 1: its name, its count and a status (Matched, Chosen, Skipped or Choose). Its choices stay on one row at phone width: **Use CS 262** when it has a course; **Join CS 342** when the catalog has exactly that code (`useCatalogMatch` in `lib/catalog-match.ts`), which joins in one tap with `joinCatalogCourse`; otherwise **Add CS 342** (the inline `CoursePicker`, searched for its code); **Other course** (the student's courses as pills, and a link to the catalog); and **Skip** as a quiet action at the end. A course added from the card is confirmed on it: "CS 342 added to your semester."

`ImportReview` is step 2, described under `calendar.tsx`, and the syllabus review too. Its compact rows edit the title, week and hours where they stand, with an "h" beside every hours box, filled or empty, and keep the full card's test ids and labels (`draft-title-N`, `draft-week-N`, `draft-hours-N`, `draft-duplicate-hint-N`), so both views read the same. `alwaysOpen` shows one course, as for a syllabus, with its header only a heading. `calendarCourseKey` groups case/whitespace variations of the same Moodle label while retaining section and term differences. Unnamed events use their event IDs. `courseQuery` extracts the leading subject/number for search only; it neither guesses a course name nor automatically creates or joins anything. These helpers do not change ICS parsing, semester-week calculation or server matching.

### `src/components/CalendarChanges.tsx`

US-50 (#166). "Changes in Moodle", at the top of the calendar screen: "Prototype demo moved from week 4 to week 5." or "Problem set 2 (week 5) is no longer in your Moodle calendar.", each with **Move to week 5** or **Remove it**, and **Keep mine**; **Accept all** when there is more than one. It calls `settleCalendarChanges`, then the store's `replaceTasks` and `removeTasks` (new) so the forecast follows. If saving fails, the change stays and the screen says nothing changed.

<img src="design/ui/screenshots/166-calendar-changes.png" alt="Changes in Moodle: Prototype demo moved from week 4 to week 5 with Move to week 5 and Keep mine; Problem set 2 no longer in the calendar with Remove it and Keep mine; Accept all 2" width="200">

### `src/components/CalendarLinkCard.tsx`

US-48 (#164). A "Moodle calendar" card on the Courses tab, shown only when the semester comes from the server. Before a link is saved, it says where to find it in Moodle (Calendar, Export calendar, Get calendar URL) and offers a box and **Save** ("Checking…" while the server fetches it). The server's reason shows under the box when it refuses. Once saved, the box empties and the card says "Connected · saved Nov 16", with **Review calendar events** (opens `app/calendar.tsx`, US-49) and **Replace link**: the link holds a private token, so the phone never shows it again.

<img src="design/ui/screenshots/164-calendar-link.png" alt="The Moodle calendar card on Courses, refusing a link from another site: The link must be a calendar link from moodle.calvin.edu." width="200">

### `src/components/ReminderCard.tsx`

#156, AI screen 3 (`docs/design/ui/ai-screens.html`). A reminder at the top of Forecast: the course and assignment ("MATH 251 · Problem set 1"), one line with one action and one number ("Finish it this week: 3 hours, due week 3."), and "1 of 2 today", so the daily limit is visible rather than trusted. **Open This week** goes there; **Dismiss** closes it. The mockup draws a phone notification; the app has no notifications yet, so this first version shows the same content as a card. The server decides when there is one; the card only shows it.

<img src="design/ui/screenshots/156-reminder.png" alt="Forecast with a reminder card at the top: MATH 251, Problem set 1, Finish it this week: 3 hours, due week 3, 1 of 2 today, Open This week and Dismiss" width="200">

### `src/components/CheckinCard.tsx`

#155, AI screen 2 (`docs/design/ui/ai-screens.html`). One question on the Forecast tab, "Is CS 262 still on schedule?", with the AI's one-line reason, and two buttons. **Yes, still accurate** saves the answer. **Something changed** turns the card into a week box and an hours box for each of the course's open tasks, filled in with what the app has now. **Save** checks every row with `checkDraft` (the US-30 check) and sends only the rows that changed, and the forecast redraws from the saved tasks. **None of these** saves that answer. The card hides once the server has the answer, and stays with the server's message if saving fails.


### `src/lib/course-label.ts`

`courseName(course)` and `courseLabel(course)`. A course made without a name is saved with its code as the name (#319), so screens read "CS 112 · CS 112" (usability test 2). `courseName` is null when the name is empty or only the code again (ignoring case, spaces and punctuation); `courseLabel` is "THTR 203 · Acting", or just "CS 112". Used by the Forecast's recommendation, assignment details, course cards and the course picker. Tests: `course-label.test.ts`, `course-code-once.test.tsx`.

### `src/components/CategoryTile.tsx`

The two-letter tile, coloured by category through `categoryColor` in `theme.ts`. The letters mean colour is never the only signal. Every screen passes it `categoryOf(task)` from `lib/categories.ts`: the kind the assignment has, or else a guess from its title. Usability test 2 found This week and Upcoming showing blank gray tiles while the details showed "HW", because only the details guessed.

### `src/components/SpikeNotice.tsx`

The heads-up cards on the Courses tab, for course spikes in the next three weeks. Each reads like a calendar entry: the week in a block, the course, its hours out of the weekly capacity, and a bar of how much of that week the course alone takes. The accessibility label says all of it in words. No push notifications.

### `src/components/SyllabusReminder.tsx`

US-26. A card at the end of the Courses tab that says "Keep your syllabi up to date" and why: if a class changed its schedule, the student should update its syllabus so the forecast stays accurate. The SRS has not decided when or how often reminders appear (OI-09), so it shows whenever the Courses screen opens, and a **Dismiss** button hides it until the app is opened again. Nothing is stored.

### `src/components/CourseCards.tsx`

The courses on the Courses tab, one card each: code and name, a small 15-week strip of that course's own hours with its spike weeks in `theme.accent` and other weeks in `theme.rule` (#246), and the peak in words ("Busiest in weeks 5, 6 and 7 · week 7: 14 hours"). A course's spike means a large share of the week's time, not necessarily more work than the student has available, so its bars no longer use red. Forecast load thresholds/colours are unchanged. It replaces the old course chips and difficulty list. Text and accessibility labels carry the meaning, so colour is never the only signal. At 390 px in Expo web fixture mode, CS 262's card showed two accent peak bars and no red bars, with its existing busiest-weeks text intact.

**Attendance display (#244):** course cards show no absences badge, status dot, or attendance wording in their accessible name, including fixture data. Nhyira confirmed the newer team decision to remove the display everywhere on 1 December, superseding the initial board instruction to retain it for fixtures. The shared course row cannot establish an individual student's remaining absences, and the semester store does not persist a reliable sample-vs-real marker for a server-loaded sample. No empty badge container or reserved badge styles remain. `attendanceStatus`, `absencesRemaining`, their tests, and all server/schema fields are retained for a possible future per-student feature. Course names, workload bars, peak text and Remove course are unchanged.

### `src/components/ScreenHeader.tsx`, `LoadPill.tsx`

Every tab draws its own header with `ScreenHeader`: a small line naming the semester ("Fall 2026"), a large title, and whatever belongs beside it. The title has a line of its own. Given `week`, it shows `WeekChip` on the line under the title, "Week 3 of 15" from `semester.currentWeek` and `WEEKS_IN_SEMESTER` (US-46); every tab passes it. `LoadPill` names **Light week**, **Busy week** or **Heavy week** (#243), so Light cannot be mistaken for display mode. Its spoken label is "This week is light/busy/heavy". `WeekFigures` keeps its existing spoken summary without repeating "week". A dot and a light tint carry the same load colour as the bars; the words themselves stay in ink at the existing 13-point size. Expo web fixture-mode checks at 390 px confirmed Busy week and the longer Heavy week fit next to Help and Log out (now in Settings, #315) without wrapping or reducing the font. The chip and whatever goes beside the title share that line (`testID="screen-header-meta"`) and wrap onto a second line when they do not fit, instead of squeezing the title: at 375 points in week 15, "Week 15 of 15" with the load pill, Help and Log out had broken the title as "Forecas" / "t" (end-to-end pass, 8 Dec 2026).

### `src/components/SummaryRow.tsx`

A row that opens something else: an icon in a tinted circle, a title, one short line and a chevron. Forecast uses it for **Heads up** and **Busiest weeks** (both open Courses), and This week for **Later this semester** (opens Forecast).

### `src/components/LogOutButton.tsx`

`LogOutButton` is the Log out row at the foot of Settings (#315), in the warning colour; it asks first. `LogOutLink` is the same action as a line of text, for the loading and error screens. Both call `signOut()`, and the root layout takes the student back to Log in. Both draw nothing when there is no session around the screen.

### Starting a new semester (#305)

`POST /semester/new` requires the signed-in session and `{ confirm: true }`. `Store.startNewSemester` removes only that student's enrollments, all tasks (including their descriptions), week hours, check-ins, Moodle imports/enrichments/skips and semester start date. The account, shared catalog/reviews, weekly hours, semester length and saved Moodle link remain. The response is the cleared semester including empty `weekHours`; this does not archive the old semester (#314).

MemoryStore clears all collections before yielding. SupabaseStore makes one `start_new_semester` RPC; its student-scoped deletes and start-date update run in one database transaction. The function locks consistently with task creation/sample loading, checks that the student exists, and grants execution only to service_role. `migration_305_new_semester.sql` upgrades existing databases; schema.sql/reset.sql also include the function. A failed transaction rolls back every deletion; there is no partial-delete fallback. The route then reads the cleared semester, so a lost response can be retried against an already empty semester.

The client API sends confirmation only from the explicit confirmation flow and rejects a response that has not cleared courses, tasks, week hours and the start date. The semester context replaces its state only after success, deduplicating a pending reset. Fixture mode uses an equivalent device-only reset. The chosen semester length is deliberately kept in both stores and the client, and remains editable in welcome step 2. `NewSemesterConfirmation` explains what is removed/kept, offers Cancel, disables repeated confirmation/cancel while saving, and keeps the data displayed with a retryable error when the request fails. On success the caller opens `/welcome?newSemester=1`: the existing welcome starts directly at step 2 and requires the new start date, without sign-up account controls. The enabled Settings row expands this confirmation; success replaces Settings with that welcome route.

Tests: server new-semester.test.ts covers confirmation/authentication, all erased collections, retained settings/account/catalog/link, other-student isolation, repeat resets and failure; Supabase request tests pin one RPC and no fallback. SQL-file checks pin fresh/upgrade/reset agreement and privileges. Client new-semester-api.test.ts and new-semester.test.tsx cover protocol/invalid responses and confirm/cancel/failure/retry with real context state; welcome.test.tsx covers direct entry at the required date step.

### `src/components/Welcome.tsx`

Step 2 says "Set your semester start date" and "Already in the semester? Choose the first day of classes." (#303). The Monday-based week explanation follows.

The first-run welcome (US-47, #162) in four steps: what the app does, the day the semester began (#259, `SemesterStartPicker`), the hours a week (the same rule and messages as `CapacityEditor`, from `lib/capacity.ts`), and Add a course. Skip on steps 1–3 and Later on step 4 call `onClose`. It takes the hours, start date and callbacks as props, so it is tested on its own. Optional `accountEmail` and `onStartOver` add the new-account check on step 1 only; other steps and Help retain the usual content. `requireStartDate` (true only on the route opened right after sign-up) hides Skip on step 2 and refuses to continue without a date, because the week cannot be worked out without it.

#307 and #306 redesigned it. A four-part progress bar replaces "Step N of 4" (a screen reader still hears "Step 2 of 4"), and Back on steps 2 to 4 returns to the step before with what was entered still there. Each step has a round icon. Step 1 shows `ForecastSketch`, a small made-up Forecast whose bars take their colour from `loadBand`, so a bar over the dashed line is always heavy (the empty screens reuse it with `example`, #316). Step 2 puts the date in one field with a calendar icon (`SemesterStartPicker`, styles shared with the web version in `SemesterStartPicker.styles.ts`); tapping it opens the calendar on iOS or the dialog on Android. Android's dialog closes once a day is picked; the iOS calendar stays open, with the full date showing in the field, until **Done**, because its year wheel picks a year as soon as it scrolls (usability test 2, `start-date-stays-open.test.tsx`). Under it, `startDateSummary` says what the date means: "Week 1 starts Monday, Aug 31. That makes this week 15." Step 3 asks "How many hours do you set aside?" with `HoursPicker`: a large number with minus and plus and quick picks of 8, 10, 15 and 20 (`QUICK_HOURS`). A tap moves one hour; holding past `HOLD_DELAY_MS` keeps counting every `REPEAT_MS` until the finger lifts. The tap uses `onPress`, not `onPressIn`, because on the web a quick click only reaches `onPressIn` when there is an `onPress` too. The number is still a text box, so typing works, and the range and messages are unchanged. Step 4 shows its ways to start as tiles with an icon and one line (`ChoiceTile`, shared with the empty screens), Link Moodle calendar first and filled; with no courses it also offers Try a sample semester (`onTrySample`), and the route closes the welcome to Forecast once the sample has loaded.

### `src/components/HelpButton.tsx`

The How Crunch Week works row in Settings (#315). It opens the welcome again. It used to be the ? beside Log out on Forecast and the empty screens.

### `src/app/settings.tsx`, `SettingsButton.tsx`, `SettingsRow.tsx`

#315. The header used to hold the dark mode switch, the ? and the log-out icon, which read as a cluster of five. Now `ScreenHeader` draws one gear (`SettingsButton`, "Settings", 44 points) on its top line, on every tab and the empty screens, and it opens Settings, its own screen with Back. In order: **Appearance** (`AppearancePicker`); **Semester**: the start date with the week it gives (#304), which opens `SemesterStartPicker` and a Save in place, the hours a week, which opens the welcome's `HoursPicker` with the same checks and messages, and Start a new semester (#305), which asks for explicit confirmation before clearing; **Help** (`HelpButton`); **Account**: who is signed in, and `LogOutButton`. A save closes its editor and shows `SavedNote`; a failed one keeps it open with the reason. `SettingsRow`, `SettingsGroup` and `SettingsSection` draw the rows, the white cards and the small headings; a row is at least 52 points tall and has a chevron only when it opens something.

### `src/components/DraftCard.tsx`

### `src/components/DraftCard.tsx`

Issue #146: the editable assignment card used by the syllabus review screen. It
keeps the existing field test IDs, labels and edit/remove callbacks, with a wrapping
title, visible Week and Hours labels, 44-pixel controls and an accessible ready or
needs-review icon. `DraftNotice` gives hints and errors the same icon-and-words
layout. `DraftBlocker` derives a singular or plural missing-week/fixing summary from
`checkDraft`, hiding it when nothing is invalid. It does not change the Add action,
block duplicates or save any data.

### `src/components/Figure.tsx`, `SectionHeader.tsx`

`Figure` is one large number with a small label; `WeekFigures` and the This week screen both use it. `SectionHeader` is the small-caps heading with a rule that starts each group.

### `src/components/Busy.tsx`

#308: one way for the whole app to show it is working. `BusyBars` are bars in the app's teal that rise and fall in a wave, like the Forecast's weeks (#264 started this for reading a syllabus); `size="small"` is three short bars that fit beside a button's words. `useReduceMotion` reads the phone's Reduce Motion setting and follows it if it changes: with it on, the bars stand still in a low, high, low shape. It starts as on, so nothing moves before the setting is known. The bars are hidden from screen readers; the words beside them say what is happening.

- `BusyPanel`: the large bars on a soft card with a message under it, for waits that take a while: reading a syllabus PDF, finding assignments with AI, loading the semester and reading the Moodle calendar.
- `BusyLabel`: a button's words. While busy, Save becomes Saving… with small bars in the text's own colour, so they read on a teal button and on a plain link, in light and dark. Every save button uses it: weekly hours, one week's hours, an estimate, an assignment's details and Done, the hours review, the check-in, changes in Moodle (only the tapped button moves), the calendar link, the Moodle and syllabus Add to semester, an assignment's description, the welcome, Log in and Create account, and the sample's Load and Clear.
- `SavedNote` and `useSavedFlash`: a tick and "Saved" for 2.5 seconds (`SAVED_MS`) after saving the weekly hours, where the screen otherwise looks as it was. Saves that close a card, move to the next step or already say what they did (one week's hours, the calendar and syllabus status lines, the task details' "Saved." line) do not add it.

The This week tab's Done button swaps its tick for the small bars while it saves, the course search and course save show the bars beside "Searching..." and "Saving course...", and removing a course shows "Removing CS 262…".

### `src/components/ServerStatus.tsx`

`LoadingView` (`BusyPanel` with "Loading your semester") and `ErrorView` (the error message and a **Try again** button). Only the provider uses them, while the semester is loading or has failed to load. They stand in for the whole app until then, so both offer **Log out** (`LogOutLink`): a phone that cannot reach the server is never stuck.

### `src/app/_layout.tsx`

expo-router's root, and the front door. It holds the `SessionProvider` (with `serverAuth()`, or `localAuth` in sample-data mode) and keeps the splash screen up until the check for a saved session is done, so a student who is still signed in never sees Log in flash past. Below that is a stack split with `Stack.Protected`: signed out, only `/login` exists; signed in, only the tabs and `/syllabus` do, and expo-router sends the student to whichever side is open. The `SemesterProvider` wraps the stack only once someone has signed in, so the semester loads after Log in and a server that is down never hides the Log in screen. It also reads `EXPO_PUBLIC_USE_FIXTURE`: when that is `1` it passes the fixture as `initial`, otherwise it passes `undefined`, which makes the provider fetch from the server. The back button on Add a Syllabus says "Back" (`headerBackTitle`), not the name of the screen before it, "(tabs)" (issue #163).

### `src/app/(tabs)/_layout.tsx`

The tab bar from layout Option A (#96): **Forecast** (`/`), **This week** (`/week`) and **Courses** (`/courses`), one focus per screen, with Ionicons icons (filled when the tab is open). A folder in brackets groups screens without changing their addresses, so `router.push('/week')` lands on the This week tab. Each screen draws its own header, so the tab bar's is hidden. The bar is 56 points tall plus the phone's home bar inset, so the 12 point labels show whole under their icons.

Every file imports Ionicons from `@expo/vector-icons/Ionicons`, not from `@expo/vector-icons`: the second pulls in every icon family, and each adds its font to the app.

### `src/app/(tabs)/index.tsx` — screen 1, Forecast

Route: `/`

One focus: the header (with the load label and the log-out icon), the week figures and week strip, and the wall card with its **Plan this week** button. A week's assignments (`WeekDetail`) open when its bar is tapped and close on a second tap. Below, two rows open the Courses tab: **Heads up** (how many notices in the next three weeks) and **Busiest weeks** (the course with the heaviest single week).

When the semester comes from the server, the screen checks the Moodle calendar in the background with `fetchCalendarChanges` (US-50): a **Moodle calendar** row under Course spikes says "2 changes and 1 new event to review" and opens the calendar screen, or says the link stopped working and opens Courses; with no link saved, or nothing new, there is no row, and the screen never waits for it. It also asks `fetchReminder` once and shows `ReminderCard` at the top if the server gives one (#156), then asks `fetchCheckinQuestion` once and shows `CheckinCard` above the figures if there is a question (#155). Each is asked for once, because a reminder the server hands out counts toward the day's limit. With sample data, no AI on the server, or any failure, there is no card and the screen is as before.

It calls `weeklyLoad` and `nextWall` on every render. That is fine at this size and clearer than caching.

### `src/app/(tabs)/week.tsx` — screen 2, This week

Route: `/week`

Two figures (hours landing this week against capacity, and items left to do), then the outstanding work in `groupThisWeek`'s groups: Overdue, Due this week, Next week. Each `TaskRow` has a labelled Done pill calling `toggleDone` and, when the task has no estimate, an **Add estimate** link calling `saveTask`. Below the groups, `CompletedTasks` lists the done work behind a "Completed (n)" line, so a mistaken tap can be undone with `toggleDone`, and a **Later this semester** row counts the work due after next week and opens Forecast, where each week's bar lists it.
Once the Done save succeeds, its hours leave the figures and forecast, but the row stays in its group, marked done with Undo, and the HoursReview card (US-23) is drawn directly under it (US-45). The task moves to Completed only when the card is skipped, or saved and closed. Undo puts it back as not done and hides the card. Ticking a second task moves the first one on.

Done and Undo first save through the task API. A failed save keeps the task and figures unchanged and shows the error; successful completion keeps the existing Marked done / Undo and hours-review flow. CompletedTasks and Forecast UI are unchanged.

### `src/app/(tabs)/courses.tsx`: screen 3, Courses

Route: `/courses`

The courses first (`CourseCards`), then **Heads up** (`SpikeNotice`) for the next three weeks, then the syllabus reminder. A **+ Syllabus** button in the header opens the syllabus screen. None of this needs acting on every day, so it lives here instead of crowding Forecast.

### `src/lib/email-check.ts`

Issue #239: a pure, advisory domain check used only after sign-up form validation. It lowercases the domain, finds the nearest of calvin.edu, gmail.com, outlook.com, hotmail.com, yahoo.com and icloud.com within two Levenshtein edits, or notes an uncommon final label. Common endings and any two-letter country code are allowed. It makes no request and never decides whether an address is valid.

### `src/app/login.tsx` — Log in

Route: `/login`, the first screen of the app (US-27). Log out on Forecast comes back to it.

#367: one centered block in the middle of the screen. The logo, CRUNCH WEEK, the title and the subtitle are centered over the card and the link inside it; the header, notice, card and sample-data note share one column (`styles.column`, full width up to 420), so on a tablet or the web the card stops at 420 and sits centered. Each stays a direct child of the scroll content, because `useKeepAboveKeyboard` measures the card there (#157). Labels and fields inside the card stay left-aligned.

Two forms on one screen: **Log in** (email and password) and **Create account** (also a name), switched with the link under the button (US-20). Before asking the server it checks that every field is filled in, that the email looks like an email, and, for a new account, that the password has the 8 characters the server asks for. While waiting the button says "Logging in…" or "Creating account…" and cannot be pressed twice. Login credential refusals use the neutral #239 typo guidance; sign-up refusals and other errors keep their current messages. A session that ended shows a notice at the top until the student starts typing. On success the root layout opens the app. In sample-data mode a note under the form says any email and password open the app. Form-validation errors and refused requests show their message in red at the top of the form, above every field, and closes the keyboard (issue #157). The field being typed in always stays above the keyboard, so the message does too, even when a field is tapped again to fix the mistake. Dragging the page also closes the keyboard, and the form scrolls clear of it. When the keyboard opens, the whole card, button and Create account link included, moves up to sit just above it (`useKeepAboveKeyboard` in `src/lib/keep-above-keyboard.ts`, issue #260); before, the keyboard covered the button. The welcome hours card does the same.

Issue #239: the first Create account tap for a suspicious domain shows a note under Email instead of submitting. Use replaces only the domain; Keep mine hides the note, and either Keep mine then submit or a second submit of the same email proceeds. Editing Email resets the note and acknowledgement. Log in does not run this check. A fresh account-correction form starts in Create account mode with the email from `session.signUpEmail`, and no name or password.

### `src/app/welcome.tsx` — First run (US-47)

The welcome as a screen, opened as a modal with no header. It gives `Welcome` the semester's weekly hours and `setWeeklyCapacity`, its start date and `setSemesterStartDate` (#259), opens Add a course in its place, and goes back (or to Forecast) when closed. `app/(tabs)/_layout.tsx` opens it once for a new account: when the session says `newAccount`, it calls `welcomed()` first and then pushes `/welcome` with `fromSignUp=1`, so it never opens twice. On this first-run route only, step 1 shows "Your account: <email>" above the heading and "Wrong email? Start over", and step 2 requires a start date. A null email hides the line. Start over calls the session correction path, which signs out and prefills only Email on Create account. Help opens the plain route, so it does not show correction controls and the start date can be skipped.

### `src/app/add-assignment.tsx` — Add an assignment

Adds one assignment by hand (usability test 2). Before this, the only way was a "Week N:" line in the syllabus paste box, which testers called "very janky" and did not expect. The form has course chips (starting on the course in the `courseId` route parameter, or the first), a title, the due week (starting at this week) and optional hours. It checks the boxes with `checkDraft` from `lib/review.ts`, the same rules as the syllabus review, saves through `addTasks` (POST /tasks), adds the result to the semester, and clears the title and hours so the next one can be typed. A failed save adds nothing and keeps what was typed. It is opened from **+ Assignment** beside **+ Syllabus** on Courses, and from **Add an assignment** on This week. Tests: `add-assignment.test.tsx`.

### `src/app/syllabus.tsx` — Add a syllabus

### `src/app/syllabus.tsx` — Add a syllabus

Route: `/syllabus`, reached from the **+ Syllabus** button on the Courses tab (US-28).

With no courses (#356), Add a Syllabus starts with **Step 1 of 2: Your course**, a school icon tile, and the shared `CoursePicker` inline with one instruction. Joining or creating a course adds it to the semester store and chooses it for **Step 2 of 2: Its syllabus** on the same route. A check-mark confirmation names the added course, and its selected chip has a tinted background, bold label, and native/web selection state. A failed save stays on the course step with its error and retry; an existing code still requires Join. Fixture mode keeps its read-only explanation and makes no course requests. Empty Forecast, This week, and Courses keep their Add a syllabus action.

The student picks one of their courses, pastes or types the syllabus text, and presses **Find assignments**. The text goes through `scanSyllabus` from `lib/inputs.ts`, and the screen lists each assignment found (title, due week, and hours when the syllabus states them) and every line it could not read, so nothing is silently dropped. Each assignment found is shown as boxes for its title, due week and hours, with a Remove link (US-30). Add to semester checks every one with checkDraft (lib/review.ts) and shows a message on each bad one. When all are valid it saves them with POST /tasks and only then adds them to the semester, so the forecast never changes while the student is still reviewing.

After a successful save (#353), the form is replaced by a check mark, a bold saved-count title, and a separate course and week-range line from the saved tasks, with **See them on Forecast**, and **Add another syllabus**. Starting another import clears old errors; the empty-input alert appears only after an empty Find tap. Previously saved assignments remain available to the duplicate hints. The moving Adding indicator stays until the save finishes.

Issues #236 and #237: **Find assignments** stays enabled for an empty box, dismisses the keyboard on tap, and answers empty or whitespace-only text locally with "Paste your syllabus or choose a PDF first." No reading request is made. Typing or selecting a PDF clears the message (cancelling the picker keeps it). Each completed reading lays out a fresh result section and scrolls its start into view once, including same-size replacement results; edits and stale layout callbacks do not scroll. For #235, AI failure uses exactly "Couldn't read this with AI, so the basic reader was used. Check the results below." The existing note position/style and scanner fallback remain; provider status codes and server reasons are not shown there.

Issue #146 gives the results a soft accent review banner, an ASSIGNMENTS section
header and count, a course context line, and extracted `DraftCard` rows. A summary
under Add explains invalid drafts using the existing checks. The extras use GRADE
WEIGHTS and POLICIES headers with labels left and values right, retaining the
not-saved notice. Intake, scanner, AI run fencing and saving are unchanged.

Issue #238 (usability test 1) adds guidance in words only; the flow is unchanged. A line at the top says what to do: choose the PDF, and check what is found before it is added. The paste example is no longer placeholder text in the box, where it looked like real content; it is a label ("Or paste the syllabus, one assignment per line.") with a faint "For example: Week 4: Lab report (3 hours)" under it, and the same example is the box's accessibility hint. The review banner says what to check: "Check each assignment's week and hours, and remove anything that isn't an assignment." with "Nothing is added until you tap Add to semester." under it. The lines the basic reader could not read are folded into one row, "Couldn't read N lines", with a **Show** / **Hide** button (`UnreadLines`), still below Add to semester. A new reading starts folded, because the results section is keyed by run. When a reading finds nothing (round 1: "Week 2" typed alone), the banner says "No assignments found. Each one needs a week, for example: Week 4: Lab report (3 hours)." instead, since there is no Add button to point at, and the unread lines start open. This uses `foundCount`, what the reading found, so removing every item by hand keeps the checking banner. Tests: `src/__tests__/syllabus-guidance.test.tsx`.

**Choose PDF** (US-29) opens the file picker (`lib/pick-pdf.ts`), sends the PDF to `POST /syllabus/text` with `extractSyllabusText`, puts the text that comes back in the text box, and scans it like pasted text. When the server cannot read the PDF (scanned, locked, too large), its message is shown above the text box, so the student can paste the text instead.

**Reading with AI** (issue #145). When `getAiStatus` says the server has an AI, **Find assignments** sends the text to `readSyllabusWithAi` instead of `scanSyllabus` (a pasted text and a PDF's text alike). The screen says "Reading your syllabus. This takes about 30 seconds." and disables the button while it waits. The answer fills the same boxes through `fromReading`, so reviewing and adding are unchanged. A week the AI did not find is left blank, highlighted and explained, and the assignment cannot be added until it is filled in. The grade weights and policies it found are listed under the assignments as "not saved yet", since saving them waits on the course tables (#144). Every Find or PDF is a numbered run (a PDF takes its number when the picker returns, and is dropped if anything newer happened while the picker was open; only the PDF that set "Reading the PDF" may clear it), and an answer or failure for an older run (another course chosen, a newer Find or PDF started) is dropped, so a reading never fills the boxes of the wrong course or overwrites a newer one; Add is disabled while a reading is pending. When the server reports `dropped` items, the screen warns that the list may be incomplete. If the AI fails for any reason, the simple scanner runs and a short note says so, so a student always gets a result. With no AI on the server nothing changes.

### `src/theme.ts`

Colours and spacing. There are two palettes with the same names, `lightTheme` and `darkTheme` (#251); spacing, touch size and radius are shared. `useTheme()` returns the student's in-app choice of Light or Dark from `useAppearance()` when they made one, and otherwise the one that matches `useColorScheme()`, the phone's (or browser's) setting. Reading the choice directly is what makes the switch work on the web too. It changes while the app is open. Components never import the colours directly: each file has a `makeStyles(theme)` function outside the component, and the component calls `useStyles(makeStyles)`, which rebuilds the styles only when the theme changes. The plain `theme` export is the light palette, for tests. `loadColor(hours, capacity, theme)` maps a week's load band to that theme's colour, and `categoryColor(category)` gives a category's colour (the same in both, because the tiles carry white letters). `onAccent` and `onAccentSoft` are for text on the accent colour (buttons, the teal card): white in light, near-black in dark. The three colour systems (interface, load bands, categories) are never mixed. In both themes every text colour (`ink`, `muted`, `faint`, `accent`, and `heavy`, used for errors) reaches WCAG AA, 4.5 to 1, on `bg` and `surface`, and `onAccent` does on `accent`; `contrast.test.ts` checks it. `app.json` has `userInterfaceStyle: "automatic"`, without which the phone always reports Light, and `_layout.tsx` wraps the app in `AppearanceProvider` (outside the session, so the saved choice applies before Log in) and draws `<StatusBar style="auto" />`, which follows `useColorScheme()` and so the choice too.

### `src/state/appearance.tsx`

The student's choice of look (#251): `'system'` (Same as phone, the default), `'light'` or `'dark'`. It is applied with React Native's `Appearance.setColorScheme` (`'auto'` for Same as phone), so `useColorScheme()` reports it everywhere and the phone's own alerts, keyboard and date picker follow it too. That call does not exist on the web: turning the switch on there used to throw "Appearance.setColorScheme is not a function" (end-to-end pass, 8 Dec 2026). The call is now skipped where it does not exist, and `useTheme()` reads the choice from `useAppearance()`, so the web build changes look too. On the web the choice is not saved between visits (SecureStore is phone only). React Native forgets the override when the app closes, so `AppearanceProvider` saves each choice and applies the saved one at start; until it is read, or if it cannot be, the app follows the phone. It saves through an `AppearanceStorage` (`load`, `save`): SecureStore in the app, a stand-in in tests. A failed save still changes the look, it is only forgotten on restart. `useAppearance()` returns `'system'` when there is no provider, so screens rendered on their own in tests are unaffected.

### `src/components/AppearancePicker.tsx`

Same as phone, Light or Dark as three buttons side by side in Settings (#251, #315), the chosen one filled. A screen reader hears a radio group named Appearance. It replaced the switch at the top of every tab, which could choose Light or Dark but never go back to following the phone. Each button calls `choose(...)` from `useAppearance()`.

---

## Server Data Access Layer

The Express server uses a Data Access Layer to separate API routes from database operations.

### `server/src/data/store.ts`

Defines the asynchronous `Store` interface. `getSemester(userId)`, `updateSemester(userId, updates)`, `listCourses(userId)`, `getCourse(userId, id)`, `listTasks(userId, filters)`, `getTask(userId, id)`, `updateTask(userId, id, updates)` and `addTasks(userId, tasks)` put the student first. `loadSample(userId)` returns the copied semester, or null if any course enrollment or task already exists. The route turns null into 409. Weekly capacity lives in `student_settings`, with fifteen hours when no row exists. Shared syllabus, grade-weight and course-policy methods keep their course-only signatures. Check-ins and week-hour overrides keep their existing student-first signatures; saving details for an unknown catalog course still raises DatabaseError.

The catalog methods are searchCatalog(userId, query), enroll(userId, courseId) and createCourse(userId, { code, name }). A creation returns `{ created, course }`; created=false means a duplicate suggestion, with no enrollment. An unknown enrollment target returns null. The routes map these outcomes to 409 and 404 respectively.

### `server/src/data/course-catalog.ts`

The shared code-normalization rule, readable ID base and course-input validation. Limits of 40 code characters and 200 name characters match the database; character counting follows Postgres char_length rather than JavaScript UTF-16 units. The routes validate here, the memory store compares the same keys, and the Supabase store passes them as named SQL function parameters.

### `server/src/data/memory-store.ts`

Implements the `Store` interface using the existing in-memory database. The catalog is shared, with enrollments, owner-tagged tasks and a settings map kept separately. A new account starts empty; resetDb restores the catalog and clears every student's data. Existing route fixtures call withSample(api) after resetting, so sample-dependent expectations remain explicit. Each student's check-ins, week hours and calendar records are kept in `details` in `db.ts`, which starts empty like their tables and is emptied by `resetDb()`. Their methods hand back copies, like rows read from a database.

### `server/src/data/supabase-store.ts`

Implements the `Store` interface using `@supabase/supabase-js`. It reads and writes data in Supabase and maps database fields to the application's data types. Course reads require an inner enrollment match; task requests filter user_id. loadSample calls load_sample_semester once, which locks the student and copies the whole sample transactionally. Only then does it read the resulting semester. `replaceGradeWeights` calls the database function `replace_grade_weights`, which deletes and inserts a course's weights in one transaction, so a failure keeps the old ones.

### `server/src/data/task-ids.ts`

`nextTaskId(courseId, taken)` gives each task added through POST /tasks the first free `<course>-syl-N` id. Both stores use it, so an added task gets the same kind of id either way.

### `server/src/data/clear-sample.ts`

`clearSample(store, userId)` (#262) takes the sample back out for `POST /semester/sample/clear`. Because a student's own tasks always get `<course>-syl-N` ids, a task whose id is in the sample is the sample's. Each sample course with no work of the student's own is left through `leaveCourse`; a sample course the student added work to keeps that work and loses only its sample tasks. It returns false (the route's 409) when no sample task is left. It uses only `Store` methods, so it works the same with either store. It is not one transaction: if it stops partway, calling it again finishes. Tests: `server/src/__tests__/clear-sample.test.ts`.

### `server/src/data/create-store.ts`

Selects the storage implementation at startup:

- When `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are configured, the server uses `SupabaseStore`.
- Otherwise, the server uses `MemoryStore`.

The environment variables are configured in `server/.env`, which must never be committed to Git.

### `server/src/data/database-error.ts`

Defines `DatabaseError` for database query failures. The Express error handler returns HTTP 503 with a JSON error response for these failures.

### `server/src/app.ts`

The Express routes use asynchronous `Store` methods rather than directly accessing the in-memory database.

The order of what runs on each request matters (US-21, #44):

1. **CORS.** Names Expo Web's address (`CLIENT_ORIGIN`, default `http://localhost:8081`) and allows cookies, in place of `*`, which browsers refuse once a cookie is sent. Answers the browser's OPTIONS preflight, which needs no session.
2. **`/api/auth/*`**, Better Auth's own routes (see `auth.ts` below). They come before `express.json()`, because Better Auth reads the request body itself.
3. **The session check.** Asks Better Auth whose session the cookie belongs to and appends every renewal cookie to the response. With no valid session it answers `401 { "error": "Sign in first" }`, before parsing a body. The session stays on `res.locals.session` for the routes.
4. **`express.json()`.** Signed-in requests with broken JSON still get 400.
5. **Every other route**, `/syllabus` included.

`PATCH /semester` (US-32) takes `{ weeklyCapacity }`, a whole number of hours from 1 to 80, and returns the whole semester with it. Anything else is a 400 with a JSON error, and nothing changes. Its tests are in `server/src/__tests__/weekly-capacity.test.ts` (test plan row TP-36).

`PATCH /semester/weeks/:week` (#148) takes `{ hours }`, a whole number from 1 to 80 or `null`, and gives that week its own hours (or clears them) in `week_hours`, through the store's `setWeekHours`. It returns every week with its own hours, in order. A week outside 1 to 15, or other hours, is a 400 and nothing changes. `GET /semester`, `PATCH /semester` and `POST /semester/sample` include `weekHours` (`withWeekHours` in `app.ts`), so the phone gets them with the semester. It is a PATCH, not a PUT, because the web app's CORS answer allows only GET, POST and PATCH. Tests: `server/src/__tests__/week-hours.test.ts`.

### `server/src/rules.ts`

Limits that code checks, shared by the routes and matching the database's `CHECK`s. `MAX_WEEKLY_CAPACITY` (80) lives here, used by `PATCH /semester`; the database's `week_hours` uses the same limit. `MAX_HOURS` (100) and `isValidHours` (more than 0 and up to 100) moved here from `app.ts` (#155), so both `app.ts` and the check-in route use the same rule. `WEEKS_IN_SEMESTER` (15) is shared by the week checks. Tests: `rules.test.ts`.

### `server/src/auth.ts`

Login on the server (US-21), with [Better Auth](https://better-auth.com). `docs/design/LOGIN_DESIGN.md` is the contract with the phone half (#43). Students sign up and sign in with an email and a password, and get a session cookie that lasts 30 days, pushed back each day the app is used.

- **Where accounts are kept.** With `DATABASE_URL` (Supabase's Postgres) they are saved in Better Auth's four tables (#127). Without it they live in memory, so the server and the tests run with no setup; they disappear on restart. Same idea as `create-store.ts`.
- **Settings.** `setting(name, devDefault)` reads `DATABASE_URL`, `BETTER_AUTH_URL` and `CLIENT_ORIGIN`. Outside production a missing or empty one uses its development default. With `NODE_ENV=production` it stops the server at startup instead, so production never quietly keeps accounts in memory or thinks it lives at `localhost`. Better Auth does the same for `BETTER_AUTH_SECRET` itself. Tests: `production-settings.test.ts`.
- **Who may sign in.** `trustedOrigins` lists the app (`crunchweek://`), Expo Go while developing (`exp://`), and Expo Web. A request that carries a cookie, or comes from a web page, must come from one of these, or Better Auth answers 403. The phone's `expoClient` says where it comes from with an `expo-origin` header.
- **Not here this sprint:** checking that an email belongs to the student, and forgot-password. Both need the server to send email.

### `server/src/ai/`: the AI reading a syllabus (issue #145)

One module talks to a language model, and everything else goes through it, so tests hand in a fake one. It uses the OpenAI-style chat-completions API, so changing provider is a change to `server/.env` (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, listed in `.env.example` with no values). With any of the three missing there is no model and the app works as before.

- **`model.ts`:** `createModelClient()` returns a `ModelClient` (`complete(prompt)`) or `null`. It understands both a plain JSON answer and the streamed answer Calvin's service always sends, even with `stream: false`. A body that starts with `{` is plain; anything else is read as Server-Sent Events (comment lines and `event:` lines ignored, an event's several `data:` lines joined, pieces joined in order), so a leading `: keep-alive` line does not matter. Reading the body is inside the same error boundary as the request. A failure becomes a `ModelError` with a message safe to show a student, never one that holds the address or the key. One answer can take about 30 seconds, so the wait is 60 seconds. For every non-2xx, the server logs the status and the provider's JSON error message (at most 500 characters). Settings and echoed runs of four or more consecutive prompt words are redacted, case-insensitively; isolated shared words remain readable. Control characters are flattened, and the raw body is never logged. A missing/unreadable message uses a fixed placeholder; provider details are never passed to the student.

**If AI reading reports HTTP 400 "Model not found" (#235):** the key can be valid while the configured model id has been retired. Check the provider's authenticated `GET /models` catalog privately and set `AI_MODEL` in the local `server/.env` to an exact available id, then restart the server. Do not print, copy to another file, log or commit settings. Do not silently select another model in code. On 1 December, changing only the local model setting restored a signed-in, in-memory `POST /ai/syllabus` using the existing sample syllabus: HTTP 200, three validated assignments, four grading weights and no dropped items. The request's JSON format and all field checks were retained. A phone and the original usability-test PDF still need a separate end-to-end check.
- **`syllabus-reading.ts`:** `buildPrompt` asks for JSON in a fixed shape and tells the model that the syllabus text is data, not instructions. `parseReading` checks every field and throws away what does not fit: a week outside 1 to 15, or hours outside 0 to 100, become blank (the student fills them in); an assignment with no title, or a weight that is not a label and a percentage from 0 to 100, is dropped and counted, and so is anything past the caps of 100 assignments and 30 weights, so `dropped` says how much of the answer was lost. The root of the answer must be an object: a list holding one is refused. The model's own "unsure" flag is ignored, because it was wrong for undated quizzes in testing.
- **`routes.ts`:** `aiRouter(model)` gives `GET /ai/status` (`{ available }`) and `POST /ai/syllabus` (`{ text }` in, the checked reading out; 400 for no text, 413 over 30,000 characters, 502 when the model fails or its answer cannot be used, 503 with no model). `app.ts` mounts it after the session check, so both routes need a signed-in student.

The weights and policies are returned but not saved yet (#144). The reminder (#156) will build on `ModelClient` too.

- **`checkin.ts`** (#155): `buildSnapshot` builds what the AI is shown: the current week, and each course with its open tasks from this week on and when the student last answered about it. It leaves out courses with nothing open and courses answered in the last 7 days (`RECENTLY_CONFIRMED_DAYS`), so "Yes" means "don't ask again for a while". `checkModelAnswer` checks the AI's answer: the course must be one from the snapshot or nothing is asked, and a reason that is blank, over 200 characters or has a digit in it is dropped, because the AI never produces a number. The question's words come from code, not the AI.
- **`calendar/link.ts`** (US-48, #164): `checkCalendarLink(text, hosts)` decides whether the server may fetch a pasted link: `https` only, a host from `allowedCalendarHosts()` (the setting `MOODLE_CALENDAR_HOSTS`, default `moodle.calvin.edu`), no other port, no user name or password, at most 2,000 characters. That keeps the server from being pointed at other addresses (a server-side request forgery). Its problems are written for the student and never repeat the link, which holds a private token.
- **`calendar/fetch-calendar.ts`** (US-48): `fetchCalendar(url, fetchFn)` fetches a checked link once, with no redirects followed (Moodle redirects a wrong token to its login page, and a redirect could leave Moodle), a 10 second limit and a 5 MB limit, and accepts only a body that starts with `BEGIN:VCALENDAR`. It returns why it failed (`unreachable`, `refused`, `not-a-calendar`, `too-large`) with a message for the student.
- **`calendar/routes.ts`** (US-48): `calendarRouter(store, fetchFn, hosts)` gives `GET /calendar/link` (`{ saved, savedAt }`, never the link) and `POST /calendar/link` (`{ url }`: 400 for a link it will not fetch, 422 when Moodle answers with something that is not a calendar, 502 when Moodle cannot be reached, otherwise saved with `store.saveCalendarLink` and `{ saved: true, savedAt }`). The stores keep the link in `calendar_links` (Supabase) or `details.calendarLinks` (memory). Reading the calendar's events is #165.
- **`calendar/ics.ts`** (US-49, #165): `parseIcs(text)` reads the events out of a Moodle calendar export: each event's `UID`, `SUMMARY`, `DTSTART` and `CATEGORIES`, with folded lines joined and escaped text undone. Events missing an id, a title or a date are skipped. `parseIcsDate` reads `20261116T235900Z`, a time with no zone (as UTC) or a whole day, and refuses impossible dates. A timed value with a `TZID` is read in that zone (#253), and `localCalendarDate` gives the calendar day a moment falls on in its own zone, so a 23:59 Detroit deadline stays on its Detroit day. Written here rather than added as a dependency, since these four fields are all the app needs.
- **`calendar/proposals.ts`** (US-49): turns events into tasks to review. Week 1 comes from `resolveSemesterStart` in `weeks.ts`: the student's stored start date when they have one (#259), otherwise `semesterStart(currentWeek, today)` counting back from this week (#253). `weekOf` puts a date in weeks 1 to 15 or nowhere. `matchCourse` finds the student's course in Moodle's `CATEGORIES` (its short name, such as "CS262-A FA26"), then the title, matching whole codes only and giving up rather than guessing when two match. `taskTitle` drops "is due". `buildProposals` places each event by `localCalendarDate` in its own zone, leaves out events added before (by event id) and outside the semester, counts both, marks an event the syllabus already added (same course, title and week), and sorts soonest first.
- **`calendar/routes.ts`, events** (US-49): `GET /calendar/events` fetches the saved link (checked again, in case the allowed hosts changed) and returns `{ proposals, alreadyAdded, outsideSemester }`; 409 with no saved link, and the link's 400, 422 or 502 in plain words when it stops working. `POST /calendar/events` takes `{ tasks: [{ eventId, courseId, title, dueWeek, estimatedHours? }] }`, checks every one first (409 for an event added before or twice), adds them with `store.addTasks`, and records each event with `store.recordCalendarImports` (`calendar_imports`), so it is never offered again. It is its own route rather than `POST /tasks` because the event ids have to be recorded with the tasks.
- **`calendar/changes.ts`** (US-50, #166): `findChanges(events, imports, tasks, start)` compares the events the student added (each recorded with its week, #165) with a fresh copy of the calendar: **moved** when the event is in another semester week, **removed** when it is gone or now outside weeks 1 to 15. An event whose task the student already deleted is left out. New events are not changes; they are the #165 review.
- **`calendar/routes.ts`, changes** (US-50): `GET /calendar/changes` returns `{ changes, newEvents }`, with the same 409, 400, 422 and 502 as the events route (both use one `loadCalendar` helper). `POST /calendar/changes` takes `{ accept, keep }` (lists of event ids) and works the changes out again from a fresh copy, so only real, current ones are settled: an accepted move changes the task's week (`updateTask`), an accepted removal deletes the task (`deleteTask`, new in both stores), and keeping either leaves the task alone. Either way the record is brought up to date (`recordCalendarImports`, `deleteCalendarImports`), so the change stops showing. Ids that are not current changes are ignored. It returns `{ tasks, removedTaskIds }`.
- **`reminders.ts`** (#156): the limits around a reminder, in code with no model call. `pickReminder(semester, shown, now)` returns nothing once `MAX_REMINDERS_PER_DAY` (2) were shown that day (UTC), and otherwise the open assignment with hours, due this week or next, never reminded about before: soonest due first, then most hours, then by id. `reminderText` is the fixed line ("Start it this week: 6 hours, due week 4." or "Finish it this week: …" for work due now). `ReminderLog` is the record of what was shown and when, in memory as the card asks, so a restart forgets it; moving it to the database can follow. `nextReminder` picks, records and returns what the phone shows, with `countToday`. "Never during class" waits for a class timetable.
- **`reminder-routes.ts`** (#156): `reminderRouter(store, model, log, now)` gives `POST /reminders` (`{ reminder }` or `{ reminder: null }`; never an error). It is a POST because the reminder it gives is recorded. With no AI set up it always answers null, so the app works as before; the first version never calls the model. The log and the clock are parameters, so tests use a fixed clock.
- **`checkin-routes.ts`** (#155): `checkinRouter(store, model)` gives `GET /checkin` (`{ question }` or `{ question: null }`; never an error, since the card is optional, and any AI failure or answer that is not JSON just means no question) and `POST /checkin` (`{ courseId, answer, changes? }`; 400 for a bad answer, a bad change or changes with the wrong answer, 404 for an unknown course; for `changed`, every change is checked before any is saved, then `store.updateTask` gets the new `dueWeek` and `estimatedHours`, and `store.saveCheckin` records the answer and its time). `app.ts` makes the model once with `createModelClient()` and hands the same one to `aiRouter` and `checkinRouter`.

`updateTask` in both stores can now change `dueWeek` too, for the check-in's "Something changed". US-44 (#159): `PATCH /tasks/:id` now accepts it too, a `dueWeek` from 1 to 15, checked with the other fields before anything changes. A title is ignored; renaming is left out for now. A body with none of `done`, `estimatedHours` or `dueWeek` is a 400 (TP-28), but any one on its own is enough, so the details screen can send just a new week. The Supabase store used to return before adding `due_week` when nothing else changed, so a change of week on its own (the check-in card) was never saved; every field is now gathered first. Tests: `server/src/__tests__/task-details.test.ts`.

#310: `PATCH /tasks/:id` also accepts a `description`, so a student can add, change or clear what an assignment is about on its details. It is trimmed; blank text or `null` clears it. Anything that is not text, or is over `MAX_DESCRIPTION_LENGTH` (10,000 characters, in `server/src/rules.ts` and `client/src/lib/task-edit.ts`), is a 400 and changes nothing. Both stores already saved and cleared it (#248), so the route was the only server change. A Moodle import never overwrites what the student wrote: `buildProposals` offers a description only for a task with none, and an event whose description was accepted is never offered again, even after the student clears it. On the details, the "What it is about" card has **Add** or **Edit**, which opens a multi-line box with the whole description, **Save** and **Cancel**. `checkDescriptionEdit` checks it first and sends nothing when it did not change. Tests: `task-details.test.ts` and `calendar-events-routes.test.ts` (server), `task-detail.test.tsx` (client).

### Supabase SQL Scripts

The database setup scripts are located in `server/db/`:

- `server/db/schema.sql`: creates the Supabase database tables and relationships.
- `server/db/seed.sql`: populates the shared calendar and course catalog; it does not create student tasks.
- `server/db/migration_course_catalog.sql`: backfills normalized course keys, enforces uniqueness, and adds literal catalog search plus transactional create-and-enroll. Existing migrations stay unchanged.
- `server/db/migration_own_semester.sql`: adds private task ownership and weekly capacity, removes ownerless sample tasks, and creates the atomic sample-copy function.
- `server/db/reset.sql`: resets the database for a fresh setup.
- `server/db/migration_144_course_tables.sql`: adds the course tables for the AI screens (#144) to a database that already has data. `docs/design/DATABASE_DESIGN.md` section 3.7 describes them.

`server/src/__tests__/sql-files.test.ts` keeps these files in agreement, since CI cannot run Postgres: `schema.sql` must define each new table exactly as the migration does, `reset.sql` must drop every table in a safe order, and every table and column the Supabase store uses must exist.

Run the SQL scripts using the Supabase SQL Editor.
See `server/README.md` for the setup instructions.

The server does not require these scripts when running with
`MemoryStore`, which is the default without Supabase credentials.

## Tests


Client: 1653 passing tests across 97 suites (#320). Server: 1099 passing tests across 49 suites, with 4 optional hosted-database checks skipped (checked 1 December for #235). The model-client suite grew from 19 to 28 tests; no client code changed. The server includes 12 student-isolation route tests, 6 PostgREST request checks and 3 migration consistency checks.

```bash
npm test                      # all of them
npx jest src/lib              # just the pure functions
npx jest --watch              # while you work
```

| File | Count | Covers |
|------|-------|--------|
| `src/__tests__/course-attendance.test.tsx` | 2 | #244: no shared absences badge or accessible attendance wording on a server-loaded real account or in fixture mode; preserves names, peak workload text and course-removal action; both cases failed against the old badge |
| `src/__tests__/empty-screens.test.tsx` | 12 | #316: each empty tab's headline, sentence, example picture (marked and hidden from screen readers), tile order and where each tile goes |
| `src/__tests__/empty-semester.test.tsx` | 8 | empty tabs, shared sample replacement, busy taps, conflict recovery, retry after refusal, syllabus without courses and fixture isolation |
| `src/__tests__/load-sample-api.test.ts` | 5 | sample POST, conflict refetch, server message, invalid data and expired session |
| `src/lib/workload.test.ts` | 52 | the forecast, bands, walls, start weeks and display helpers |
| `src/lib/tasks.test.ts` | 30 | ranking, grouping, Coming up, start timing, attendance, and category-based start phrases |
| `src/lib/estimate.test.ts` | 5 | `parseEstimate` |
| `src/lib/inputs.test.ts` | 296 | US-24: syllabus scanning, crowd estimates and `processInputs`, including boundaries, seeded random input, hostile or oversized input, and calendar date prefixes with normal titles preserved |
| `src/lib/api.test.ts` | 12 | `fetchSemester` (success, bad status, wrong shape, unreachable) and `resolveBaseUrl` |
| `src/lib/syllabus-api.test.ts` | 24 | `extractSyllabusText`: posting the PDF, passing the server's message on when it refuses one, replies that are the wrong shape, and an unreachable server |
| `src/__tests__/screens.test.tsx` | 11 | both screens render; checking off work; the two screens together |
| `src/__tests__/tabs.test.tsx` | 4 | the tab bar: opens on Forecast, switches to This week and to Courses, and `/week` still lands on its tab |
| `src/__tests__/forecast-focus.test.tsx` | 13 | Option A (#96), #243: what Forecast keeps and what moved to Courses, singular/plural rows, Light week/Busy week/Heavy week and "This week is light/busy/heavy" (dot in the load colour, words in ink), and Later this semester; the three updated header cases failed on the old words |
| `src/__tests__/plain-words.test.tsx` | 5 | heavy-week and clear-state sentences, allocated hours, and studying/reading start actions with now or a future week |
| `src/__tests__/front-door.test.tsx` | 14 | Log in is the front door: the app opens on it, keeps every screen behind it, opens Forecast with the semester loaded after signing in, and comes back to it on log out. Log out also works while the semester is loading and after it fails to load, and the next sign-in loads it again. US-20: a saved session opens the app straight away, the splash screen stays up until the check is done, a wrong password stays on Log in, a new account opens the app, Log out ends the session on the server, and a 401 comes back to Log in with a notice |
| `src/__tests__/contrast.test.ts` | 9 | every text colour against both backgrounds at WCAG AA (4.5 to 1), and that the measurement matches WCAG's |
| `src/__tests__/semester-stories.test.tsx` | 16 | US-01, US-02, US-03: the week strip, figures and load bands |
| `src/__tests__/start-by-recommendation.test.tsx` | 6 | US-15, US-04, US-05: the heavy-week card and start-by recommendation |
| `src/__tests__/estimate-hours.test.tsx` | 11 | US-12, US-13: adding an estimate, and tasks without one |
| `src/__tests__/assignments-by-week.test.tsx` | 13 | US-25 (visual depiction): tap a week to see its assignments, including work with no estimate yet, and tap again to close them |
| `src/__tests__/ui-design.test.tsx` | 20 | the UI design: grouped rows, categories, course chips, plan link |
| `src/__tests__/semester-from-server.test.tsx` | 4 | the provider: loading, then the app; the error screen; Try again; `initial` skips the server |
| `src/__tests__/capacity-from-server.test.tsx` | 2 | US-02 with server data: the capacity on screen is the one the server sent |
| `src/__tests__/login.test.tsx` | 9 | US-27: the email and password form, the checks on both fields, signing in with a valid form, the sample-data note, and Log out in Settings (#315) |
| `src/__tests__/login-accounts.test.tsx` | 27 | US-20 on the Log in screen: the right and wrong password, an unknown email, no connection, messages clearing, the busy button that cannot send twice, Create account (its name field, the 8-character check, an email already used, signing up then logging back in), and the notice when a session has ended |
| `src/__tests__/login-keyboard.test.tsx` | 8 | Issue #157: the keyboard closes when a sign-in, a Create account or the checks before asking the server refuse; it stays open when the screen first opens; the message is drawn at the top of the form, above every field (on Log in and on Create account), and in red; a drag closes the keyboard and the form keeps clear of it |
| `src/__tests__/keypad-closes.test.tsx` | 8 | Usability test 2: iPhone number pads have no return key, so the keypad stayed over the screen after typing hours. Every Save beside a number box closes it: assignment details (also when the hours are refused, so the message shows), the hours it took, a row's estimate, one week's own hours, and the hours set aside each week. Forecast and This week let the first tap reach Save (`keyboardShouldPersistTaps="handled"`); before, that tap only closed the keypad |
| `src/__tests__/keep-above-keyboard.test.tsx` | 6 | Issue #260: when the keyboard opens, the sign-in card scrolls up so its bottom (the button) sits just above it, on iOS (as the keyboard moves) and on Android (after the screen shrinks); a form already showing does not move, it never scrolls back up, and a form taller than the space stops with its top at the top |
| `src/__tests__/layout.test.tsx` | 2 | Issue #163: the root stack gives Add a Syllabus its title and a back button that says "Back", and still hides the stack header on the tabs and on Log in (the stack's screens are stand-ins that record their options) |
| `src/__tests__/session.test.tsx` | 22 | US-20: the session in sample-data mode and with the server, restoring a saved session (found, none, offline, failing), signing in and up, the cookie on requests from the very first one, a 401 sending the student back to Log in, and Log out |
| `src/lib/email-check.test.ts` | 16 | #239: two-edit/nearest/case-insensitive domain suggestions, every known domain, ordinary endings, country codes, subdomains and an uncommon ending |
| `src/__tests__/email-check-screen.test.tsx` | 9 | #239: first-tap no-submit note, Use, Keep mine, unchanged-email second-tap override, reset on editing, uncommon endings, login exclusion, form-validation order and unchanged sign-up errors |
| `src/lib/auth.test.ts` | 46 | US-20: the message for each answer (401, 422, 400, 500, no status, no connection), restoring a session (on a phone and on the web), Log out never failing, what each request carries on a phone and on the web, sample-data mode, and a missing server address, neutral login 401/credential-code wording and unchanged sign-up refusals |
| `src/lib/auth-client.test.ts` | 28 | US-20 against real Better Auth: the phone's real client talks to a real Better Auth server kept in memory, checking every route and answer in LOGIN_DESIGN.md, that the session survives the app closing, and that Log out ends it on the server and on the phone, with and without a connection, a successful logout sending its cookie without a reported error, the Expo dependencies needed on the phone being installed, ordinary API renewal persisted through the Expo adapter, and late responses after logout or a newer sign-in ignored |
| `src/lib/api-session.test.ts` | 57 | US-20 on every route the app calls: the cookie and `credentials: 'omit'`, a 401 ending the session, other refusals and no connection not ending it, nothing added in sample-data mode, renewal responses delivered with the sent cookie, and 401 handled before renewal storage |
| `src/__tests__/input-processing.test.ts` | 16 | US-24 told as the story: scan a syllabus, see the forecast and crunch change, crowd estimates, nothing mutated. Runs the real workload functions, nothing mocked |
| `src/lib/difficulty.test.ts` | 7 | course spike threshold, peaks, ignored work, project spreading, lookahead and notice limit, and counting each busy course once |
| `src/__tests__/difficulty-summary.test.tsx` | 7 | Heads up cards and course cards (busiest weeks, labels, hours, no standout weeks); #246 adds a 4-of-10-hour spike case asserting accent, never red, while other weeks stay rule-coloured; it failed against the old red bar |
| `src/__tests__/syllabus-reminder.test.tsx` | 6 | US-26: the reminder's text and screen reader label, the Dismiss button, and that it shows on the Courses screen in place of the old one-line text |
| `src/__tests__/syllabus-text.test.tsx` | 7 |  US-28: choosing a course, the assignments found shown in edit boxes with their week and hours, the lines it could not read, the empty case, that nothing is added to the semester, and the button on the Courses screen |
| `src/__tests__/undo-done.test.tsx` | 7 | US-31: the Completed line and its count, opening and closing it, moving a task there and back, the hours returning to this week and the forecast, the line going away after the last undo, and nothing drawn when no task is done. Queries by role and name, so the open and checked states are tested too |
| `src/lib/review.test.ts` | 36 | US-30: `toDraft`, `fromReading` (issue #145: the boxes for an assignment the AI read, with a week or hours it did not find left blank), and `checkDraft` accepting good values and rejecting a blank title, weeks outside 1 to 15 or not whole, and hours of 0, over 100 or not a number; whole-course-code warnings and same-course/title/week duplicate hints |
| `src/lib/add-tasks-api.test.ts` | 5 | `addTasks`: what it posts, the saved tasks it returns, the server's message on a refusal, an unreachable server, a reply that is not a list |
| `src/__tests__/review-before-adding.test.tsx` | 8 | US-30: editing and removing found assignments, messages for a bad week, bad hours or a blank title, the forecast unchanged while reviewing, adding on confirm, and a failed save |
| `src/__tests__/syllabus-course-step.test.tsx` | 9 | #356: two labelled steps, explicit Join, named no-match Create and labelled form, added-course confirmation and native/web selection, join/create into a correctly chosen syllabus course, failed-join retry, duplicate-code Join, pending-save lock, and read-only fixture mode |
| `src/__tests__/syllabus-added.test.tsx` | 7 | #353: singular/plural success title, course and saved week range (including one shared week and unsorted saved tasks), form replaced, Forecast navigation, another import without a premature error, duplicate hints retained, save failure, and the moving save indicator until success |
| `src/lib/pick-pdf.test.ts` | 4 | US-29: PDFs only, cancelling, the File on the web, reading the local file on a phone |
| `src/__tests__/pdf-upload.test.tsx` | 7 | US-29: sending the chosen PDF, scanning its text like pasted text and showing it in the box, cancelling, a PDF with no text offering the paste box, the server's message on a refusal, nothing added until confirmed |
| `src/lib/ai-api.test.ts` | 16 | Issue #145: `getAiStatus` (true only when the server says available, false and never throwing for an error, a wrong shape, bad JSON or no server) and `readSyllabusWithAi` (the JSON it posts, the server's message on a refusal, six wrong shapes rejected, the unreachable-server message) |
| `src/__tests__/draft-card.test.tsx` | 15 | Issue #146: titles kept on one line (Return finishes editing, pasted line breaks become spaces); good, missing-week, duplicate, error, long-title and invalid-value states; labelled editing and Remove; accessible status; singular/plural blockers, mixed invalid inputs and hidden valid/empty summaries |
| `src/__tests__/ai-syllabus.test.tsx` | 33 | Issue #145, AI screen 1: the AI's answer filling the review boxes, a missing week left blank with a hint and not addable, the review banner/count and live blocker summary, grade-weight/policy section labels and paired values shown as not saved, the waiting message and disabled button, the scanner as the fallback when the AI fails or is absent, a PDF's text read by the AI, an answer or a failure that arrives after the student changed course or started a newer reading dropped (a PDF picked after the course changed while the picker was open too, and cancelling the picker stops nothing), an older PDF finishing without clearing a newer PDF's "Reading the PDF" state, no adding while a newer reading is pending, a warning when the server dropped items, a non-blocking wrong-course warning cleared on a course switch, and duplicate hints that update on edits and allow Add or Remove, empty/whitespace input handled locally with a polite live-region alert, clear-on-type/PDF and retained-on-cancel feedback, keyboard dismissal, sanitized fallback wording, and one scroll per fresh AI/scanner result (same-size replacements and stale layouts included) |
| `src/lib/add-review-api.test.ts` | 5 | `addReview`: what it posts and where, the stored review it returns, the server's message on a refusal, an unreachable server, a reply that is not a review |
| `src/lib/capacity.test.ts` | 15 | US-32: `parseWeeklyHours` reading whole hours from 1 to 80, and refusing blank, 0, 81, decimals, negatives and words |
| `src/lib/save-capacity-api.test.ts` | 5 | `saveWeeklyCapacity`: what it sends and where, the hours it returns, the server's message on a refusal, an unreachable server, a reply that is not a semester |
| `src/lib/save-week-hours-api.test.ts` | 8 | `saveWeekHours`: a JSON PATCH to /semester/weeks/:week, null to clear, the weeks it returns, the server's message on a refusal, an unreachable server, replies that are not a list of weeks |
| `src/lib/week-hours.test.ts` | 12 | #148: `capacityByWeek`, `ownWeekHours` and `capacityIn`; the wall and the crunch moving when a week gets more or fewer hours, a week exactly at its own hours fitting, the same answers as before with no weeks of their own, and spikes measured against a week's own hours |
| `src/__tests__/week-hours.test.tsx` | 25 | #148: the tapped week's hours and Change; setting a week moving the next heavy week, stepping the dashed line, recolouring that bar and its screen reader label, the pill and figures for this week; refused values; the weekly number clearing the week; Cancel; Use my weekly hours; saving on the server first, null to clear, a failed save keeping the old hours, nothing saved when nothing changes; This week and the Courses notices using the week's hours |
| `src/__tests__/remove-course.test.tsx` | 6 | Removing a course: Remove on every card, asking first with the number of assignments that go too, the course and its work leaving every screen, Cancel keeping it, the server asked first, and a failed removal keeping the course with a message |
| `src/__tests__/weekly-capacity.test.tsx` | 15 | US-32: Change and the box with the current hours, the forecast and This week redrawn after Save (pill, next heavy week, heavy stretch, "/ 20 hrs"), refused values, nothing moving while typing, Cancel, saving on the server first, a failed save keeping the old hours, and the same hours not saved again |
| `src/__tests__/hours-review.test.tsx` | 5 | US-23: the question appearing when a task is ticked done, sending the hours for the task's course and the thank-you, blank or impossible hours not sent, the server's message on a failure, Skip |
| `src/lib/checkin-api.test.ts` | 6 | #155: `fetchCheckinQuestion` (the question, null when there is none, a wrong shape rejected) and `answerCheckin` (what it posts for Yes and for changes, the saved tasks, the server's message) |
| `src/__tests__/calendar-link.test.tsx` | 12 | US-48: the Moodle calendar card on Courses: the box and where to find the link, saving then emptying the box and saying Connected, never showing the link again, the server's reason when refused, an empty box, Checking… and no double save, Replace link and Cancel, a status that cannot be read, and no card with sample data |
| `src/lib/calendar-link-api.test.ts` | 29 | `fetchCalendarLinkStatus`, `saveCalendarLink`, `fetchCalendarEvents` (with skipped events, #254), `addCalendarEvents` (with skipped ids), `fetchCalendarChanges` (null with no link) and `settleCalendarChanges`: where they ask, the JSON sent, the server's messages, an unreachable server, and replies of the wrong shape |
| `src/__tests__/student-journey.test.tsx` | 6 | End to end on the phone: Forecast, This week, Courses and an assignment's details on one semester. Moving the Midterm on its details, more weekly hours, finishing the Midterm on This week, one week's own hours, and a first estimate each reach every other screen at once (US-10, US-11, US-35, US-39) |
| `src/__tests__/calendar-changes.test.tsx` | 15 | US-50: moved and removed deadlines in plain words, Move to week N and the task following, Remove it and the task leaving This week, Keep mine, Accept all, a failed save keeping the change, and the Forecast row (changes and new events, one change, nothing, no link, a link that stopped working, not holding up the screen, never with sample data) |
| `src/__tests__/log-out-confirm.test.tsx` | 4 | Log out asks first (usability test, 30 Nov 2026): no sign-out on the first tap, signing out on confirm, staying signed in on Cancel, and the browser's confirm on the web |
| `src/__tests__/settings.test.tsx` | 9 | #315, #304: Settings holds the look, the semester, help and the account; How Crunch Week works opens the welcome; Start a new semester opens confirmation and Cancel closes it without navigating; the start date and its week; changing it in place and the store using it; closing without saving when nothing changed; changing the hours with the welcome's picker; a bad number kept with its message; Saved going after a moment |
| `src/__tests__/semester-weeks.test.tsx` | 20 | #320: 15 weeks until set and 1 to 30 when set; after-the-semester work; the current week and the welcome's summary inside the length; drafts, task edits and the scanner checked against it; work past the end off the Forecast and the week lists; "Week 3 of 12"; 10 and 20 bars on Forecast; the This week label; Settings saving a length, warning how many assignments fall after a shorter end, and refusing 31; welcome step 2 saving the length, moving on unchanged, and refusing 0 or a failed save; `saveSemesterWeeks` |
| `src/__tests__/screen-header.test.tsx` | 4 | The title on its own line, the week chip and the items beside it sharing the line under it and wrapping, no second line with neither, and the items without a week |
| `src/__tests__/import-courses-first.test.tsx` | 14 | #318: one card per Moodle course with count and status, the matched course chosen, Add under its own code, unnamed events skipped, Next waiting with a count, skip and undo, grouped step 2 with counts and skipped list, closed courses until opened, Add all waiting for a duplicate, what is sent, removing a duplicate sends it as skipped, one by one, back to courses, and a long list showing six rows then the rest |
| `src/__tests__/syllabus-course-question.test.tsx` | 5 | #318: a syllabus naming a course the student has not added asks before its assignments; Keep, Add from the catalog, Use another of their courses, and no question when it names the chosen course |
| `src/__tests__/calendar-courses.test.tsx` | 11 | #263: group placement, catalog join/create, duplicate-code confirmation, retry and pending-save locks, whole-course skip/undo, independent unnamed events, conflicting matches and duplicate recheck |
| `src/lib/calendar-courses.test.ts` | 8 | #263: search queries, case/whitespace grouping, distinct sections and independent missing labels |
| `src/__tests__/calendar-review.test.tsx` | 24 | US-49 and #254: reading the calendar, each event's title, week and course, Which course? for an unmatched one, never marked ready until placed, the syllabus duplicate warning, what was left out, nothing new, a calendar that cannot be read, no adding without a course, what is sent, removed events left out and sent as skipped (also when every event was removed), skipped events shown again and added, the tasks reaching This week, a bad week refused, a failed add keeping the list, and Review calendar events on the Courses card |
| `src/__tests__/reminder.test.tsx` | 9 | #156, AI screen 3: the reminder on Forecast with its course, assignment, line and "1 of 2 today", "2 of 2", no card when there is none or asking fails, asked for only once, Open This week, Dismiss, above the check-in question, and never asked for with sample data |
| `src/lib/reminder-api.test.ts` | 9 | `fetchReminder`: a POST to /reminders, the reminder or null, the server's message, an unreachable server, and replies that are not a reminder |
| `src/__tests__/checkin-question.test.tsx` | 8 | #155, AI screen 2: the question and reason above the figures, no card with no question, Yes, the week and hours boxes for the course's open tasks, Save sending only what changed and the forecast redrawing, a bad week refused, None of these, a failed save keeping the card |
| `src/__tests__/syllabus-guidance.test.tsx` | 8 | #238: the what-to-do line, the paste example as a label with no placeholder, the banner saying what to check, unread lines folded with Show and Hide, folded again for a new reading, the nothing-found banner with the unread line open, the checking banner kept after removing every item, and unread lines kept below Add to semester |
| `src/__tests__/busy.test.tsx` | 9 | #264, #308: the panel's five bars and busy progress bar with its message, no animation with Reduce Motion on, started and stopped on unmount, stopping when Reduce Motion is turned on, three small bars in a given colour, the label alone when not busy, the busy words with bars in the text's colour, and Saved shown for a moment, restarted by a second save and never updating after it is gone |
| `src/__tests__/save-feedback.test.tsx` | 8 | #308: weekly hours moving while saving then Saved, then gone; no Saved after a failed save; one week's hours and Use my weekly hours moving then Saved; only the tapped check-in answer and the tapped Moodle change moving; the Done button's bars; and the semester loading panel |
| `src/__tests__/start-week.test.tsx` | 12 | #245: earlier/equal/missing/done conditions, details and explanation including Now and whole hours, own-week capacity, week-list guidance and assignment navigation, recommendation navigation with unchanged Plan route |
| `src/__tests__/task-detail.test.tsx` | 60 | US-44: the row opening the details by its id and through the title for a screen reader, the tick and Add estimate still working on their own; what the details show (title, course, due, overdue, worked on, kind, status, hours, a missing task); changing the hours and due week, no title box, refusals and nothing saved when a box is wrong; saving on the server first, only what changed, what the server kept, a failed save changing nothing, Saving… and no double save; Add estimate on the row saved on the server, and kept open when it fails; #310: the description shown, added, changed, cleared, kept on the device with no server, Cancel, nothing sent when unchanged, over 10,000 characters refused, a failed save, Saving…, and left alone by other saves |
| `src/lib/task-edit.test.ts` | 20 | US-44: `editTextFor` and `checkTaskEdit`: only the changed fields, blank hours clearing, and the week and hours limits |
| `src/__tests__/done-control.test.tsx` | 12 | #240: real mocked-fetch PATCH done true/false, reload persistence, save-before-change, repeated-tap coalescing, errors leaving state unchanged, server-kept done values, labelled row Done/Undo, overdue details Status, inline hours Save/Skip and failed row/detail saves; the row's kind tile guessed from the title, kept when stored, blank with no clue |
| `src/lib/update-task-api.test.ts` | 17 | `updateTask`: a JSON PATCH to /tasks/:id with only the given fields, a new due week, null to clear hours, an id kept inside its part of the address, the server's message, a missing task, an unreachable server, and replies that are not that task |
| `src/__tests__/marked-done.test.tsx` | 8 | US-45: the ticked task staying in place marked done with Undo and not yet in Completed, the hours question directly under it, the figures dropping straight away, moving to Completed on Skip and on Save then Close, Undo and the filled circle putting it back, and a second tick moving the first task on |
| `src/__tests__/current-week.test.tsx` | 22 | US-46: the Week N of 15 chip on Forecast, This week and Courses, following `currentWeek` rather than a fixed number, the semester name kept above the title, the old line gone, and "Now" under the current week on the strip, in its own column, moving with the semester, with every week number still drawn |
| `src/__tests__/welcome.test.tsx `| 15 | US-47 and #259: the welcome's four steps on their own: step 1 text, Skip, the start-date step (saving a date, the same date not saved, a failed save, a required date, Skip hidden), the hours box filled with the current hours, saving new hours, the same hours not saved, a bad number and a failed save staying on step 3, Add a course and Later on step 4 |
| `src/__tests__/welcome-redesign.test.tsx` | 17 | #307, #306: the progress bar read as the step, no Back on step 1, Back keeping the chosen date and the typed hours and clearing a problem, the week a start date implies (now, still to come, long past), the hours title, one hour per tap, counting while held and stopping on release, the 8/10/15/20 picks marked when chosen, minus and plus kept inside 1 to 80, the dashed-line hint beside the unchanged #261 note, and step 4's sample tile (offered, in order after Moodle, syllabus and course, loading and its error, not offered with courses) |
| `src/lib/reminders.test.ts` | 8 | #250: week 1's Monday with and without a start date, a 9 am Monday reminder in the start week with its words, whole hours, no reminder for small, done or unestimated work, passed Mondays skipped, soonest first and at most 64, and a week's own hours |
| `src/__tests__/start-reminders.test.tsx` | 8 | #250: what is scheduled and when, permission asked only with something to remind about and never after a no, rescheduled when an assignment is finished, cleared on log-out, nothing on the web, and the Android channel |
| `src/__tests__/semester-start.test.tsx` | 3 | #259: the current week worked out from a saved start date, the shared week kept when none is set, and saving a date moving the week to the one it implies |
| `src/lib/week.test.ts` | 16 | #259: `parseIsoDate`, `toIsoDate`, `mondayOf`, `semesterStartFromDate` and `currentWeekFrom`, including real-date checks, Monday anchoring, week boundaries and clamping to 1–15 |
| `src/__tests__/first-run.test.tsx` | 10 | US-47 with the real router: a new account lands on the welcome after Create account, Skip goes to Forecast and it does not open again, never after Log in or a kept session, the start date and hours set there reach Forecast, Add a course opens, and Help opens it again, account email on step 1 only, Start over with email-only prefill, and no account controls when Help reopens |





The server has its own tests in `server/src/__tests__/`, run with `npm test` inside `server/` or `npm run test:server` from the root: 1099 passing in 49 files, plus 4 optional hosted-database checks. `semester-weeks.test.ts` covers #320: the length's limits, saving it, the current week inside it, every week check using the student's own length, work past a shortened end kept and finishable, the Moodle import and AI reading, and the Supabase store. Two of them cover US-02: `GET /semester` has to include the weekly capacity and the current week. `weeks.test.ts` and `semester-start.test.ts` cover #259: the week worked out from a start date, clamping, and `PATCH /semester` saving or clearing the date in both stores. `calendar-events.test.ts` and `calendar-events-routes.test.ts` cover #253: TZID handling, local calendar days, and weeks counted from the stored start date. The PDF reader's tests are `pdf-text.test.ts` (rebuilding lines from text positions), `pdf-extract.test.ts` (real PDFs read through the worker), `pdf-worker.test.ts` (the worker's clean-up) and `syllabus-route.test.ts` (the `POST /syllabus/text` endpoint). `reviews.test.ts` covers US-22: `POST /courses/:id/reviews` (saving, 400 for a missing title or hours that are not a number more than 0 and up to 100, 404 for an unknown course) and `GET /courses/:id/reviews` (including 404 for an unknown course). `taskts.test.ts` also checks that `PATCH /tasks/:id` refuses an estimate of 0 or over 100, the same limits as the client and the database (TP-25, TP-26). It also checks that a PATCH with one good field and one bad field changes nothing. bad-json.test.ts checks that a body that is not valid JSON gets a 400, not a 500. Check-ins and week hours (#144) are covered by `course-details-store.test.ts` (against the in-memory store: saving, replacing, keeping students and courses apart, refusing an unknown course), `supabase-course-details.test.ts` (what the Supabase store sends, with a stand-in client) and `sql-files.test.ts`. `sql-files.test.ts` also checks that every database function the store calls is in `schema.sql` and in a migration file, and that `reset.sql` drops every function, which would have caught `add_student_tasks` being missing from the hosted database. `no-secrets.test.ts` fails if a Supabase key is in any file git would commit, and checks that `server/.env` is ignored (TP-44). The SQL that builds the Supabase database is in `server/db/`; see `server/README.md`.
`student-journey.test.ts` runs whole student journeys end to end through the real app (real sign-up and sessions, the real routes): a new account empty then the sample loaded once; adding, estimating, moving, finishing, undoing and reviewing work with every read agreeing; weekly and single-week hours; the calendar link refused for another site; no AI meaning no reminder or question; two students never seeing or changing each other's data; and signing out, a wrong password and every student route refused without a session.
Removing a course (`POST /courses/:id/leave`) is covered by `leave-course.test.ts` (its tasks, check-in and Moodle imports go and nothing else does; the course stays in the catalog and can be joined again; another student is untouched; a 404 for a course not taken; both stores).

Picking up changes (#166) is covered by `calendar-changes.test.ts` (moved, removed, outside the semester, a deleted task, the order; looking changes nothing; accepting and keeping each kind; only the named changes; a stale tap changing nothing; refusals; a calendar that cannot be read; `deleteTask` and `deleteCalendarImports` in both stores).
The calendar review (#165) is covered by `calendar-events.test.ts` (reading Moodle-shaped calendars, dates, weeks counted from this week, course matching, titles and the proposals) and `calendar-events-routes.test.ts` (proposing with a fixed date, no link, a link that stopped working, adding with event ids recorded, never offering an event twice, refusals adding nothing, both stores). `calendar-skips.test.ts` covers #254: removed events remembered and never offered again over repeated imports, left out of Forecast's new-event count, brought back by adding one, other students unaffected, bad ids refused, and both stores.
The Moodle calendar link (#164) is covered by `calendar-link.test.ts` (the link checks, including other hosts, look-alikes, local and metadata addresses, other ports and passwords, and the fetch: redirects refused, errors, a login page, size and time limits, and no message ever repeating the token), `calendar-routes.test.ts` (both routes with a fake fetch, saving, replacing, 400, 422 and 502 saving nothing, the earlier link kept, students kept apart, both stores, and 401 without login) and `sql-files.test.ts` (the migration, `schema.sql` and `reset.sql` agree).
The reminder (#156) is covered by `reminders.test.ts` (the limits with a fixed clock: two a day, the next day, never twice about one assignment, which assignments qualify and in what order, the fixed line, and the log) and `reminder-routes.test.ts` (no AI means no reminder, the model never called, the second and third requests in a day, the next day, done work skipped, a student with no tasks, and 401 without login).
The check-in question (#155) is covered by `checkin.test.ts` (the snapshot and the check on the AI's answer) and `checkin-routes.test.ts` (both routes with a fake AI: no AI means no question, a foreign course dropped, an AI that fails or answers with non-JSON, no repeat after answering, saving changes all or nothing, 400s, 404, and 401 without login).
`add-tasks.test.ts` covers US-30: POST /tasks adds every task with a new id, saves them, rejects ten kinds of bad input with 400, and adds nothing when any one task is bad.

`ai-model.test.ts` (35 tests), `ai-syllabus-reading.test.ts` and `ai-routes.test.ts` cover issues #145 and #235 with a fake model, so no service is called and no key is needed: reading a streamed or a plain answer, what the client sends and that errors never include the key or the address, the checks on every field of the AI's answer (weeks outside 1 to 15 and hours outside 0 to 100 become blank, bad titles and weights are dropped), and the routes (400, 413, 502 and 503, and 401 without a session). Nine initial model-client cases first failed on the old code: 400 reason logging; JSON error-string, nested-message, top-level-message and detail formats; key/address/model/prompt redaction, single-line bounded output; non-JSON or missing-message bodies; and failure while reading an error body. Seven follow-up cases first reproduced over-redaction with `buildPrompt()` and a small syllabus: two realistic model-not-found messages, changed-case and punctuated echoes, short/nonconsecutive shared words, and separate echoed runs. Echoes of four or more consecutive words are suppressed without hiding individual diagnostic words. No request-shape change was needed: the real failure was the unavailable configured model. Validation and scanner-fallback behavior remain covered by the existing reading/route and client syllabus tests.
`session-renewal.test.ts` adds five server tests: renewal headers and forward expiry for an aged session, multiple cookies preserved, signed-out broken or oversized JSON refused with 401, and signed-in broken JSON still returning 400.

`auth.test.ts` covers US-21: signing up and in, a wrong password, an email already used, a short password, a sign-in from a web page that is not trusted, the 30-day session, 401 from every other route without a session or after signing out, and 200 with one. Since every route needs a session, the other route tests sign in first with `signedIn()` from `src/testing/session.ts`, which signs up a test student and returns a supertest agent that sends the cookie.


Shared test data for the story tests is in `src/testing/fixtures.ts`, outside `src/__tests__/` so Jest does not treat it as a test file.

**Screen tests live in `src/__tests__/`, not next to the screens.** Everything
inside `src/app/` is a route as far as expo-router is concerned, so a test file
in there gets bundled into the app and breaks it at runtime — while Jest still
passes, because Jest never touches the bundler. Keep `src/app/` for screens only.

**The original function tests (`workload`, `tasks`, `estimate`) were written before the functions existed.** That is the test-driven requirement, and the git history shows it. The US-24 and PDF reader tests were written after their code, in the same pull request.

The screen tests use their own small fixture — a two-course semester with numbers you can check in your head — rather than the real one, so an edit to `data/semester.ts` never breaks them.

Three tests carry the reward loop. Two are on the week screen alone: pressing
Done removes the task from the list, and drops this week's hours from 4 to 0.
The third renders **both screens under one provider** and asserts that pressing
Done on the week screen changes the wall on the semester screen — that is the
cross-screen behaviour the whole product rests on, so it gets its own test.

---

## Adding to it

**A new calculation** → a function in `lib/`, a test beside it, written first. It takes data and returns data. If it needs to import from React, it belongs in a screen instead.

**A new screen** → a file in `src/app/`. The filename is the route. Add it to `_layout.tsx` to give it a title.

**A new field** → `types.ts` first, then the fixture, then whatever uses it.

---

## Deliberately not here


The server now supports Supabase as its persistent database through the Data Access Layer. When `SUPABASE_URL` and `SUPABASE_SECRET_KEY` are configured, the server uses Supabase; otherwise, it uses the existing in-memory store. The client still manages task completion and estimate changes locally, so those client-side changes are not yet automatically saved back to the server.

Email and password are the only way to sign in: no email check and no forgotten-password link this sprint, as LOGIN_DESIGN.md decides. No model. The syllabus scanner in `lib/inputs.ts` reads text in one fixed format, and the server can pull that text out of a PDF, but no screen uses either yet, and photos and scanned PDFs are not read at all. No real dates: weeks are integers 1–15, which removes an entire category of bug from a prototype.

No running grades. That needs the student to enter every score, which is the least reliable input available to us. PRODUCT_DESIGN.md section 3 has the argument.

The 28 course-catalog route tests and 7 Supabase request tests cover search, joining and creation. The course-catalog route tests exercise normalized spellings, name search, enrollment flags and isolation, explicit idempotent joining, new creation, duplicate409 with no enrollment, simultaneous creates, readable-ID collisions, ten-result ranking, input boundaries and session requirements. supabase-course-catalog.test.ts checks actual outgoing request shapes with a local fetch stand-in, including literal parameter data, idempotent upsert and one transactional create call. sql-files.test.ts checks schema/migration agreement, uniqueness handling and private function permissions. These checks do not execute a hosted PostgreSQL migration.
