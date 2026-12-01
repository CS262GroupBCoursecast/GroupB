# Usability Test 1: Results

What happened in the first round of usability testing, what we learned, what is already fixed, and what changes
before the next round. The scripts used are `USABILITY_TEST_INTRO.md` and `USABILITY_TEST_TASKS.md`.

**Status:** draft for the team to review.
**Date:** 30 November 2026.
**Build:** `main` at `4c649ab`, run from a laptop with Expo Go on a phone.
**Observers:** Nhyira, Colin.
**Participants:** P1 and P2, both Calvin students. Participants are named only by number here.

## How the evidence was gathered

- **P1's session was screen-recorded** (19 minutes). The recording has **no sound**, so there are no quotes from
  it, and after about minute 8 it holds only a few frames (the phone records a frame only when the screen
  changes). Times below like `[04:15]` point into P1's recording.
- **Observer notes** (Nhyira's notes, plus what Colin saw). Findings from the recording name P1. Findings that come
  only from the notes say "a participant", because the notes do not always say whose session they are from; "both"
  means the notes say both participants hit it.
- The recording was made on a team member's personal phone, so no screenshots are included here.

## Summary

The core idea landed. A participant described the app accurately when asked what it does, liked how easy it was to
turn a syllabus PDF into assignments, found the results accurate, and liked the weekly workload forecast. They felt
the app already has the features it should have. Green versus red on the forecast made sense.

The problems were mostly about **finding and changing things after setup**, and about **reading the forecast**:

1. Changing an assignment other than the one shown on This week was very hard for both participants.
2. Marking an assignment done was hard to find.
3. The syllabus screen did not explain what to do or how to check what it found, and its errors were technical.
4. The forecast chart has no hours scale, so a change to one week's hours was hard to see.
5. Buttons and chart controls felt small.

Two problems were **ours, not the participant's**: the AI syllabus reader failed on every attempt (the simple
scanner ran instead), and the test script did not match the app in Task 1 and Task 6.

## Results by task

Results are P1's from the recording; Tasks 5 to 7 and the bonus come mostly from the notes.

| Task | Result | Time | Main problems |
|---|---|---|---|
| 1. Create an account and get in | Completed, but only by making a second account | about 2.5 min | Mistyped email accepted; script asked for log out before the app allowed it |
| 2. Add a course | Completed easily | about 30 s | None |
| 3. Add deadlines from the syllabus | Assignments added; checking step not done | about 3.5 min | No guidance on what to paste; AI failed; technical errors; PDF not on the phone |
| 4. Moodle calendar (optional) | Not run | | |
| 5. Find your busiest week | Completed (per notes) | | Unclear what answer the "more work than time" question wanted |
| 6. Change an estimate, then finish an assignment | Completed with difficulty (both participants) | several minutes | Only Homework 1 could be changed easily; done control hard to find |
| 7. Change your hours | Weekly hours easy; week 9 only hard to confirm | | No hours scale on the chart; small buttons |
| Bonus: when to start a big assignment | Not answered | | The app shows the answer, but it was not noticed |

### Task 1: Create an account and get into the app

- P1 typed the email as `...@calvin.rxu` instead of `.edu` `[00:30]`. The app accepted it. After logging out, P1
  logged in with the correct `.edu` address and got "Invalid email or password" five times over about a minute
  `[01:30–02:11]`, then created a second account with the right address `[02:13]`. Nothing at sign-up shows or
  confirms the email, and the login error cannot say that the email is the problem.
- P1 also tried their own school email first, as expected; the app does not restrict domains, so this was fine.
- **Script mismatch:** the script asks the participant to log out and back in right after getting in, but the app
  first runs three welcome steps (what the app does, weekly hours, add your first course). The participant had to
  get through those before log out was possible.
- Good: the log out button was easy to recognize. P1 asked whether logging out should ask "Are you sure?" (now done,
  see Fixed since the test).
- Note from the observer: there is no "Forgot password?" option; worth deciding what it should do if we add one.

### Task 2: Add one of your courses

- Easy. P1 found Add a course, searched, and joined CS 262 and CS 336 `[02:36–03:09]`.
- P1 was confused by the "3 absences" badge that appeared on both courses straight after joining, before adding
  any syllabus `[02:52]`. The badge comes from course details shared with other students, so it is unexplained
  to a new student.

### Task 3: Add that course's deadlines from its syllabus

- The test syllabus PDF was not on the phone at the start. P1 typed lines by hand instead ("Week 2: essay 1",
  "Week 5: test 2", then just "Week 2" and "Week 3") `[03:48–06:01]`. The PDF was sent by AirDrop mid-task `[06:04]`,
  and saving it where the app could pick it took another half minute `[06:07–06:38]`.
- **The AI reading failed on every attempt** during the session. Each time the screen said "Reading with AI did not
  work this time (The AI service answered 400. Try again in a moment.), so the simple scanner was used instead."
  `[04:15]`, `[07:07]`. Students should not see a status code.
- Pressing Find assignments with an empty box showed `Send the syllabus text as { "text": "..." }`, a message meant
  for developers `[04:36]`.
- The paste box's example text ("Week 4: Lab report (3 hours)") looks like real content, and nothing says what
  format works. Typing "Week 2" alone gave "Could not read 1 line" with no hint why `[05:44]`.
- After Find assignments, the keyboard stayed up and covered the results `[04:15]`.
- Found assignments start with "?" for hours, which must be filled in `[04:20]`.
- With the PDF, the scanner found all 12 assignments with weeks and hours `[07:07]`. It
  also listed "Could not read 61 lines", every other line of the syllabus, which is noise for a student `[07:13]`.
- P1 did not edit any found item before Add to semester `[07:11–07:15]`, so the deliberately wrong item in the test
  PDF went in. Per the notes, a participant could not find how to check that what was found was correct, and felt
  the screen did not explain what was happening.

### Task 4 (optional): Moodle calendar

Not run.

### Switching to the prepared account

Not done for P1: the session continued on P1's own account with the semester from the test PDF. This matters for
Task 6 (below).

### Task 5: Find your busiest week

- Green versus red made sense to the participant.
- The participant could not tell what answer the question "Is there any week where you have more work than time? How can you
  tell?" was looking for.

### Task 6: Change an estimate, then finish an assignment

- **Both participants** could change Homework 1 but not another assignment, as the task asked. P1's This week was
  in week 3, which had no work, so This week showed only Homework 1 (under Next week) `[10:34]`. P1 went back to Add a
  Syllabus and typed "Week 6", apparently trying to change an estimate there `[11:34]`. Eventually P1 found that
  tapping a week's bar on the Forecast lists that week's work `[13:26]`, but at the time those rows did not open the
  assignment (now fixed, see below). It took far too long.
- The script's premise ("one of your assignments due this week") did not hold, because the current week had no work.
  This is why the prepared account matters.
- Marking an assignment done was hard to find for a participant: the round check mark was not read as a button. Once done, the "How
  long did it take you?" question appeared as designed `[14:00]`.

### Task 7: Change how much time you have

- Changing the weekly hours was easy (P1 set 15).
- The buttons for changing a week were small.
- After changing week 9 only, it was hard to tell whether anything changed: the chart has no hours scale, so the
  participant could not see how many hours a bar stood for.

### Bonus: when to start a big assignment

The participant could not say which week to start. The Forecast already shows a card for this ("Start working on Final project
presentation in week 14") `[08:08]`, so the problem is that it was not noticed or not connected to the question, not
that the feature is missing.

## What participants liked

- Uploading a syllabus and getting the assignments out: easy and accurate.
- The weekly workload forecast and how it laid out the whole semester.
- Green and red for light and heavy weeks.
- A participant could describe what the app does in their own words.

## What participants asked for

- Bigger buttons, numbers and chart controls.
- A chart that can be made bigger or scrolled sideways, so bars and numbers can be larger. The same participant also
  saw the value of seeing the whole semester at once, so this is a trade-off for the team to decide.
- Tap an assignment to see what it is, and a way to write down what an assignment is about.
- Notifications, which they thought would be really useful.
- Dark mode. A participant also read the "Light" label at the top as possibly meaning light mode rather than a light
  week.
- A way to delete a course (now added, see below), and a confirmation before logging out (now added).

## Fixed since the test

Merged on 1 December (Colin):

| Finding | Fix |
|---|---|
| Ask before logging out | #231 |
| No way to remove a course | #232 ("Remove course" on each course card) |
| Assignments in a Forecast week could not be opened, so most could not be edited | #226 (rows open the details; 44-point rows) |
| Work with no estimate missing from its Forecast week | #225 |
| "3 absences" read like absences used | #222 ("3 absences left") |
| "Hours" did not say what to count | #227 ("Estimated hours", and what to count) |
| Tapping the estimate box opened the details instead | #224 |

Smaller wording and bug fixes from TJ's list: #219, #220, #221, #223, #228, #229, #230, #233.

## Changes to the test script and setup for round 2

1. **Task 1:** ask for log out and log in **after** the welcome steps (or tell the facilitator to let the participant
   tap Later), since the app does not allow log out before them.
2. **Task 1:** hand the participant a printed card with the test email, and ask them to use it exactly.
3. **Task 3:** put the test syllabus PDF in the phone's Files before the session, and check that the app's picker can
   see it.
4. **Before each session:** check that AI reading works (one test syllabus through Find assignments, no "did not work"
   note). If it fails, decide whether to run the session anyway and say so in the notes.
5. **Switch to the prepared account before Task 5,** every time. Its current week must contain work, so Task 6's
   "one of your assignments due this week" is true.
6. **Task 5:** reword the second question so the expected answer is clear, for example "Which week has more work than
   the hours you set aside, and where do you see that?"
7. **Task 6:** name the assignment to change ("Project proposal"), so every participant attempts the same thing.
8. **Record sound** (with consent), or have the note-taker write quotes; this round's recording has none.

## Issues filed for round 2

**Before round 2:**

| Issue | Problem |
|---|---|
| #235 | AI syllabus reading failed with a 400 on every attempt |
| #236 | Find assignments with an empty box shows a developer message |
| #237 | Keyboard covers the results after Find assignments |
| #238 | The syllabus screen doesn't say what to do or how to check the results |
| #239 | A mistyped email at sign-up locks the student out |
| #240 | The done check mark isn't recognized as a button |
| #241 | The Forecast chart has no hours scale |
| #242 | Buttons and chart controls are too small |
| #243 | "Light" at the top could mean light mode |
| #244 | "3 absences left" shows on a course the student just joined |
| #245 | The "start early" suggestion isn't noticed |
| #246 | Bar colors on Courses don't match Forecast |
| #247 | Update the usability test script and setup for round 2 |

**Later (requests to weigh):** #248 show what an assignment is about, #249 fit the whole semester or scroll the
chart, #250 notifications, #251 dark mode, #252 what "Forgot password?" should do.
