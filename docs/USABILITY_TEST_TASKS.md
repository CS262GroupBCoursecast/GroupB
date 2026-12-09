# Usability Test: Tasks, Follow-up Questions and Closing

The main part of the Crunch Week usability test script. It starts after the background
questions in `USABILITY_TEST_INTRO.md` (section 7) and runs to the end of the session.
Read the quoted text aloud; everything else is for the facilitator and note-taker.

**Status:** updated on 9 December for the 10 December sessions (welcome redesign with
Back, Settings gear, moving save indicator, optional course name).
**Written for:** #215; updates from #247, #238, #259 and the 9 December merges.
**Setup, test accounts and the observation sheet:** #216.

---

## Session plan

The whole session, including the introduction and closing, should take 30 to 45 minutes.

| # | Task | User stories | Time |
|---|------|--------------|------|
| – | Introduction and background questions (`USABILITY_TEST_INTRO.md`) | – | 7 min |
| 1 | Create an account and get into the app | US-19, US-20, US-42, US-47 | 5 min |
| 2 | Add one of your courses | US-22 | 3 min |
| 3 | Add that course's deadlines from its syllabus | US-28, US-29, US-30 | 6 min |
| 4 | Bring in your deadlines from Moodle *(optional)* | US-48, US-49 | 4 min |
| – | Switch to the prepared account | – | 1 min |
| 5 | Find your busiest week | US-01, US-04, US-05 | 4 min |
| 6 | Change an estimate, then finish an assignment | US-12, US-44, US-08, US-31, US-23 | 5 min |
| 7 | Change how much time you have | US-32, #148 | 3 min |
| ★ | Bonus: when to start a big assignment | US-14, US-15 | 3 min |
| – | Closing questions and thank-you | – | 4 min |

**Total:** about 38 minutes without Task 4, 42 with it. Run the bonus task only if the
session is under 38 minutes when Task 7 ends. If running long, skip Task 4, then the
second part of Task 7.

Never mention times to the participant. If they are still working at about twice the
estimate, say "Thanks, that's really helpful. Let's move on to the next one," and mark
the task not completed.

Tasks 1 to 4 follow a new student setting up their own semester. Tasks 5 to 7 use a
prepared account with a full semester, so every participant sees the same data.

---

## Setup checklist (do not read aloud)

- [ ] A printed card with a fresh, unused test email for Task 1.
- [ ] The test syllabus PDF (name in #216) in the phone's Files, and findable from the
  app's PDF picker. Run it through Find assignments once: AI reading must work, and
  **Week 9: No class (Thanksgiving)** must appear (the wrong item for Task 3). If either
  fails, note it; without the wrong item, do not score that part of Task 3.
- [ ] The real first day of this semester written on the observation sheet.
- [ ] The prepared account reset: the current week has unfinished work including
  **Project proposal** with an estimate. Set its start date (gear, **Settings**,
  **Start date**) so Forecast shows "Week N of 15" with N equal to Project proposal's
  due week. Then log out (gear, **Log out**).
- [ ] A development build, if used, made after the 9 December merges (#324, #327): the
  gear opens Settings and its start date picker opens.
- [ ] Sound recording ready; ask consent first (intro, section 4). Without sound, the
  note-taker writes exact quotes.

---

## When the participant goes quiet or asks for help

After about 10 seconds of silence, use one of these, word for word:

- "What are you thinking right now?"
- "What are you trying to do?"
- "What do you expect to happen if you tap that?"

If they ask you a question, turn it back: "What would you do if I weren't here?" or
"Where would you expect to find it?"

If they are stuck for about 2 minutes, give one small hint ("Is there anywhere you
haven't looked yet?") and mark the task **with help**. Never say "right" or "wrong";
say "Thanks" or "OK".

---

## After every task

Ask these two, then the task's own question:

1. "Was there anything about this task that confused you?"
2. "On a scale of 1 to 7, where 1 is very difficult and 7 is very easy, how easy was that task?"

If time allows, also ask: "What would you change about this feature?"

**Words to note throughout (US-43):** any word the participant pauses on, questions, or
explains wrongly, especially "Crunch Week", "next heavy week", "wall", "hours you set
aside", the dashed line, "Estimate", "Left to do" and "Worked on".

---

## Part 1: Setting up your own semester

The participant starts logged out on the app's first screen.

### Task 1: Create an account and get into the app

**Stories:** US-19, US-20, US-42, US-47. **Time:** 5 minutes.

> "This is the first time you've opened Crunch Week. Get yourself into the app, to the
> point where you could start planning your semester. Your email for today is on this
> printed card. Type it exactly as it is printed."

Wait until they finish or skip the four welcome steps (step 2, the start date, cannot be
skipped after sign-up). If they ask which date to choose: "What would you choose?" Then:

> "Now imagine you've closed the app and come back later. Log out, then log back in, and
> this time type your password wrong once on purpose."

**Success:** creates an account; sets a start date and reaches their empty semester;
sees the wrong-password message, fixes it and gets back in to the same semester.

**Watch for:**
- Log in versus create account; whether the wrong-password message is readable with the
  keyboard open.
- Welcome steps: read, skimmed or skipped; use of Back; how they set hours (type, minus
  and plus, or a quick pick); which tile they pick on the last step.
- The start date they chose against the real one, and whether the line under it ("That
  makes this week N") makes sense to them.
- Whether they find Log out under the gear.

**Task question:** "What did you expect to see right after you made your account?"

### Task 2: Add one of your courses

**Story:** US-22. **Time:** 3 minutes.

> "Add one of the classes you're taking this semester."

**Success:** finds where to add a course, finds or creates their class, and can point
to it afterwards.

**Watch for:** where they look first; whether finding versus creating is clear; whether
they fill in the course name (now optional) or save with only the code.

**Task question:** "Was there anywhere else you expected to be able to do this?"

### Task 3: Add that course's deadlines from its syllabus

**Stories:** US-28, US-29, US-30. **Time:** 6 minutes.

> "Here's the syllabus for that class. Get its assignments into the app, and make sure
> that what goes in is correct."

If they add everything without looking:

> "How sure are you that everything it found is correct?"

**Success:** uploads the PDF; checks the assignments, weeks and hours; removes **No class
(Thanksgiving)** in week 9 (skip if setup found it missing); finds the assignments
afterwards on This week or Forecast.

**Watch for:** checking versus accepting all; whether they notice the wrong item on their
own; whether they can fix a week or remove an item; their reaction while the PDF is read
(the moving bars, #308).

**Task question:** "How confident are you that what went in is right?"

### Task 4 (optional): Bring in your deadlines from your Moodle calendar

**Stories:** US-48, US-49. **Time:** 4 minutes. Only with a participant who has a Calvin
Moodle account and is comfortable using it. Their link is private: never write it down,
and remove it after the session.

> "Your friend told you Crunch Week can read your Moodle calendar. Connect yours, and add
> the deadlines you want."

If they ask where to get the link: "Where would you look for it in Moodle?" Show them only
after 2 minutes stuck, and mark the task **with help**.

**Success:** pastes and saves the link; checks each event's course and week; adds the
ones they want and finds them afterwards.

**Watch for:** where they expect to paste the link; what they do with events the app
could not match to a course.

**Task question:** "What do you think happens if your professor changes a due date in
Moodle later?"

---

## Switching to the prepared account

Every time, even if the new account has work: log out, log in to the prepared account,
and confirm that **Project proposal** is due this week with an estimate. Fix any setup
problem before continuing and note the interruption.

> "For the next few tasks I've set up an account that already has a full semester of
> classes in it. Pretend it's your semester."

---

## Part 2: Planning with a full semester

### Task 5: Find your busiest week

**Stories:** US-01, US-04, US-05. **Time:** 4 minutes.

> "Without using the This week screen, find out which week this semester is going to be
> the hardest for you, and tell me why."

Then:

> "Which week has more work than the hours you set aside, and where do you see that?"

**Success:** names the heaviest week from Forecast, says it has more work than their
hours and how they know, and explains the chart in their own words.

**Watch for:** whether the bars and dashed line make sense without help; how they read
"next heavy week" and "wall"; whether they tap a bar.

**Task question:** "In your own words, what is this screen telling you?"

### Task 6: Change an estimate, then finish an assignment

**Stories:** US-12, US-44, US-08, US-31, US-23. **Time:** 5 minutes.

> "Project proposal is due this week and is going to take longer than the app thinks.
> Change how long it will take."

Then:

> "You've just finished Project proposal. Show that in the app, and tell it how long
> the assignment actually took you."

Then:

> "Oops, Project proposal is not finished yet. Fix that."

**Success:** changes and saves the hours; marks it done and answers (or skips) how long
it took; undoes it; notices the week's remaining work change.

**Watch for:** whether they find Done; whether the "how long did it take?" question feels
quick or annoying; whether they use the details screen or the list.

**Task question:** "What do you think the app does with the hours you told it?"

### Task 7: Change how much time you have

**Stories:** US-32, #148. **Time:** 3 minutes.

> "You can only spend about 12 hours a week on homework this semester. Tell the app."

Then:

> "You're going away for a weekend in week 9, so that week you'll only have about 5 hours.
> Tell the app that too, without changing your other weeks."

**Success:** sets every week to 12, then only week 9 to 5, and notices which weeks now
have more work than time.

**Watch for:** where they go to change hours (Forecast or the gear's **Hours a week**);
whether every week versus one week is clear.

**Task question:** "Did the app change what you expected it to change?"

### Bonus task: When to start a big assignment

**Stories:** US-14, US-15. **Time:** 3 minutes. Only if the session is under 38 minutes.

> "You have a big project coming up. When should you start working on it so it doesn't
> pile up at the end?"

**Success:** finds the suggestion of which assignment to start and when, and explains it.

**Task question:** "Would you follow that suggestion? Why or why not?"

---

## Closing questions

> "That's all the tasks. Thanks for working through them. I just have a few last
> questions about the app as a whole."

1. "What was the most confusing or frustrating part?"
2. "What did you like the most?"
3. "If you could change one thing about the app, what would it be?"
4. "Would you use Crunch Week for your own classes? Why or why not?"
5. "Is there anything else you'd like to tell us?"

---

## Thank-you

> "That's everything. Thank you so much for your time today. Everything you said, and
> especially the places where you got stuck, shows us exactly what we need to fix. Your
> feedback is going to make Crunch Week easier for every student who uses it after you.
> Do you have any questions for us before you go?"

---

## After the session (do not read aloud)

- Log out of both accounts and remove the participant's Moodle link if they saved one.
- Within 10 minutes, the facilitator and note-taker each write down the three biggest
  problems they saw.
