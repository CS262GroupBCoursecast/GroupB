# Usability Test 2: Results

What happened in the second round of usability testing, what we learned, what is already being fixed, and what
changes before the next round. The script used is [INTRO.md](INTRO.md) and [TASKS.md](TASKS.md); round 1 is in
[TEST_1_RESULTS.md](TEST_1_RESULTS.md).

**Status:** draft for the team to review.
**Date:** 9 December 2026.
**Build:** `main` at `75192ef` (the 9 December merges, #330 to #338), run from laptops with Expo Go on a phone.
**Observers:** Colin, Nhyira.
**Participants:** Calvin students, named only by letter in Colin's write-up. This document calls the participant in
Nhyira's session "N".

## How the evidence was gathered

- **Colin's sessions:** screen recording (picture only) and observer notes. His analysis is in #345, with the full
  write-up in the team's shared document. This document summarises it and does not repeat its detail.
- **Nhyira's session:** a 22-minute screen recording with **no sound**, and Nhyira's observer notes. Times like
  `[08:10]` point into that recording. The recording was made on a personal phone and shows the participant's login
  details, so no screenshots are included here.

## Summary

The core of the app worked. Everyone finished the main tasks, the forecast was clear to them, they liked the look and
the colours, estimating hours was easy, and one tester asked for the app on the App Store. N found the busiest week
and the over-hours weeks easy to see, and called the app user friendly and intuitive.

The problems were about **getting set up** and about **changing hours**:

1. Students could not find their own class in the course search (N spent about 2.5 minutes on it).
2. After adding a syllabus, nothing clearly said it worked, so N added it again.
3. Adding a single assignment by hand meant going through the syllabus screen ("very janky").
4. The hours a week (the dashed line) and one week's own hours were confused, and neither control was easy to find.
5. Smaller iPhone problems: the start date year wheel, and the number keypad staying open.
6. Too many taps, and buttons whose purpose was unclear.

Two problems were **ours, not the participants'**: the test setup (a server error in N's session and a "Failed to
compile" in Colin's, both from the laptops serving the app) and a script that did not match the app.

## Findings from Colin's sessions

Each has an issue and a pull request with tests, ready for review.

| Problem | Change | Issue | PR |
|---|---|---|---|
| Adding one assignment by hand was "very janky" | A new Add an assignment screen | #339 | #346 |
| Typing a date in the syllabus box gave "No assignments found" | The paste box also reads dated lines | #340 | #347 |
| "CS 112 · CS 112" | The code shows once when the name is the same | #341 | #348 |
| Gray tiles on Upcoming and This week | Lists show the kind of work | #342 | #349 |
| The year wheel jumped to 2027 by itself | The iPhone calendar stays open until Done | #343 | #350 |
| The number keypad stayed open | Every Save beside a number box closes it | #344 | #351 |

For the team to decide (from Colin's write-up): freeze the build during tests, explain "hours a week", fewer taps and
clearer buttons, and fix the test script, which asked testers to set hours a week that were already filled in.

## Nhyira's session

N followed Tasks 1 to 3 on a new account, then did Tasks 5 to 7 on the same account; the switch to the prepared
account was skipped.

| Task | Result | Time | Main problems |
|---|---|---|---|
| 1. Create an account and get in | Completed after server errors | about 3.5 min | "The server answered 500" on log in and sign up (setup fault) |
| 2. Add a course | Completed, but not their own class | about 2.5 min | Their class was not in the catalog; no next step offered |
| 3. Add deadlines from the syllabus | Completed, then repeated | about 1 min | No clear confirmation; wrong course accepted |
| 4. Moodle calendar (optional) | Not run | | |
| 5. Find your busiest week | Completed easily | | None |
| 6. Change an estimate, then finish an assignment | Completed | about 2 min | About 40 s to find the assignment to open |
| 7. Change how much time you have | Completed with difficulty | about 9 min | Could not find hours a week; changed an assignment instead of the week |

### Task 1: Create an account and get into the app

- Log in and Create account both failed with "The server answered 500. Please try again." for the first 3.5 minutes
  `[00:00–03:30]`. The laptop serving the app could not reach the database on the campus network; it was switched to
  a local store mid-session, and the account was created at `[03:30]`. This is a setup fault, not the app's design,
  but students should not see a status code.

### Task 2: Add one of your courses

- N searched for their own classes: "CS 108" gave "No matching courses", then "E" and "Engl" `[04:40–06:50]`. They
  scrolled the four-course list twice and backed out to the empty Forecast twice, then joined CS 336 `[07:12]`.
  The catalog only grows as students create courses (#311); "No matching courses" did not suggest creating it, and
  the Create a new course button above the results was not tried.
- From the empty Forecast, N tapped **Add a syllabus** and got "Add a course first", a dead end `[07:00]`.

### Task 3: Add that course's deadlines from its syllabus

- N opened the PDF picker, did not find the file and pasted the syllabus text instead `[07:30]`.
- The pasted text was the **CS 262** syllabus, but CS 336 was the chosen course. The app found 12 assignments and
  added them to CS 336 with no warning `[07:50]`.
- After Add to semester the form cleared. The only success sign was a small grey "Added 12 assignments to CS 336."
  next to a red "Paste your syllabus or choose a PDF first." `[08:00]`. N pasted the same syllabus again; every item
  then showed "Already in your semester", so nothing was added twice `[08:20]`. The notes say "no confirmation
  after adding a syllabus".
- The review also listed "Couldn't read 61 lines" again `[08:20]`, as in round 1.

### Task 5: Find your busiest week

- Easy. Week 15 stood out in red above the dashed line `[08:40]`. Per the notes the colours made sense, and the
  busiest week and the weeks over the hours were easy to see.
- N spent about three minutes on the Forecast, tapping the week 15 bar and reading its detail `[10:10–13:30]`.

### Task 6: Change an estimate, then finish an assignment

- N opened Final project presentation from the week's list, changed the estimate from 12 to 11 and saved
  `[13:40–14:30]`, then tapped Mark as done `[14:40]`. Week 15 dropped to 0 hours and the assignment appeared under
  Completed on This week `[15:00–15:40]`.
- N then marked it not done again and week 15 went back to 11 hours `[15:50]`. Both directions worked.
- Per the notes, marking done was straightforward once found, but at first N was not sure what to tap.
- Because the start date put the semester in its last week (week 15 of 15), This week listed every earlier
  assignment as **Overdue** `[17:00]`, a wall of red that a real student mid-semester would not see.

### Task 7: Change how much time you have

- Looking for the hours set aside each week, N opened Settings twice and both times expanded **Start a new
  semester**, the option that clears the semester, then cancelled `[09:30]`, `[10:00]`. **Hours a week** sits right
  above it and was not opened.
- Asked to change week 5 only, N opened Lab 1, the assignment due in week 5, and changed its hours from 3 to 5
  `[16:40–17:10]`. The week's own "Change" link ("You set aside 10 hours in week 5, your weekly number. Change") was
  on screen several times and never tapped `[11:10]`, `[17:50]`.
- N found Hours a week in Settings and changed it from 10 to 15 at `[18:20]`, about nine minutes after first looking.
- The notes say the week 5 task was confusing, N could not find the default hours, it took many taps, and the
  purpose of some buttons was unclear.

### Other notes

- The Courses header reads "1 COURSES" with one course `[08:30]`.
- N suggested showing **recent changes** on the Forecast, for example which weeks moved after an edit.

## What participants liked

- The forecast: clear, with colours that make sense.
- The look of the app.
- Estimating hours was easy.
- User friendly and intuitive.
- One tester asked for it on the App Store.

## Issues filed from Nhyira's session

Findings already covered by Colin's issues are not repeated.

| Issue | Problem |
|---|---|
| #353 | After adding a syllabus, show what was added instead of an empty form |
| #354 | Make one week's hours easy to change, and tell it apart from hours a week |
| #355 | Settings: move Start a new semester away from Hours a week |
| #356 | Add a syllabus on an empty screen leads to Add a course first |
| #357 | Courses header says "1 COURSES" |

Evidence added to existing issues: #311 (the class was not in the catalog) and #318 (a syllabus for one course was
added to another).

## Changes to the test script and setup for round 3

1. **Freeze the build:** no pulls, branch switches or edits on the laptop serving the app during a session.
2. **Check the server before each session:** log in with a test account; the database must be reachable on the
   network in use.
3. **Switch to the prepared account before Task 5,** every time (round 1 asked for this too). Its start date must put
   the semester mid-way, so This week is not all overdue.
4. **Task 7:** do not pre-fill the hours a week the participant is asked to set (Colin's report), and say "hours for
   week 5" so it is not read as an assignment's hours.
5. **Task 2:** include the participant's own course in the catalog beforehand, or tell them which course to add.
6. **Record sound** with consent, or have the note-taker write quotes; both rounds' recordings are silent.
