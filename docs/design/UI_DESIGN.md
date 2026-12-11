# Crunch Week: User Interface Design

This document covers the user interface: who uses it, what each screen is for, how
the screens relate, and the visual language they share.

It is the working session that [PRODUCT_DESIGN.md](PRODUCT_DESIGN.md) §5 deferred. PRODUCT_DESIGN.md decides
*what the product does and why*; this document decides *what the user sees and
touches*. [CODE.md](../CODE.md) describes how it is built.

The layout described here is **Option A, tabs with one focus per screen**, which the
team chose at its meeting (recorded on issue #96 on 11/2). The proposals it was chosen from are in
[`docs/design/ui/layout-proposals.html`](ui/layout-proposals.html), the first drawings of the
screens are in [`docs/design/ui/screens.html`](ui/screens.html), and screenshots of the app
before and after the change are in §14.

---

## 1. Who this is for

One user: **a student in the middle of a semester.**

Three things about the context of use shape every decision below.

**It is used on a phone, briefly, between other things.** Walking out of a lecture,
sitting down in the library, last thing at night. Not at a desk, not for long.

**It is opened when the student is already behind or worried.** That is the moment
the product is for. The interface should reduce the number of things to work out,
not add to them.

**It is checked often and edited rarely.** Reading the forecast is the common case.
Marking something done is the only routine write. Everything else is setup, and
setup happens once.

That ratio is the reason the forecast is the first screen after Log in, rather than
a menu or a dashboard.

---

## 2. Design principles

These come from the product thesis in PRODUCT_DESIGN.md and constrain the interface.

**The count must be true.** No screen shows a number the computation layer did not
produce. Where a value is unknown, the interface says so rather than estimating.
An unestimated task shows no hours, and an assignment with no recorded history shows
no difficulty meter.

**Every warning carries an action.** Telling a student that week 6 is overloaded,
with no way to act on it, adds worry without reducing it. Where the interface reports
a problem it also names the next step: which assignment to start, and when.

**Show scale, not just dates.** A list of due dates is what every calendar already
does. Bar height is the product: it is what says how *big* something is, not just
when it lands.

**One focus per screen.** Each screen answers one question, and the most important
thing on it is obvious in a few seconds. Everything else is a summary that opens on
a tap, not a section that is always on screen.

**Work should be recognisable at a glance.** Assignments carry a category, and that
category sets a colour and a tile wherever the assignment appears. A problem set
should not look like an essay from across the room.

**The reward is the heavy weeks getting lighter.** There are no points, streaks or badges.
Finishing work visibly shortens a bar, and that is the entire feedback mechanism.
It cannot be farmed, and it means exactly what it appears to mean.

**Never a place to study.** The interface organises and tracks. It does not explain
course material. This keeps the product out of competition with tools that do that
better, and keeps the screens small.

---

## 3. Information architecture

Log in is the front door. Behind it, three tabs, each with one job.

```
Log in (/login)            nothing else opens until the student signs in
    │
    ▼
┌──────────────────────────── tab bar ────────────────────────────┐
│ Forecast (/)          This week (/week)        Courses (/courses) │
└─────────────────────────────────────────────────────────────────┘
                                                      │  + Syllabus
                                                      ▼
                                          Add a syllabus (/syllabus)
```

| Tab | The question it answers |
|---|---|
| Forecast | How heavy is the rest of my semester, and what should I start? |
| This week | What do I do now? |
| Courses | What does each course look like, and what is coming up in them? |

**Why tabs.** Before this layout, one Semester screen stacked ten regions in a single
scroll (the list is in issue #96), so the one thing to act on was buried among
reference material. The tabs split that screen by job: the forecast and its action
stay on Forecast, the work list is This week, and everything that does not need
acting on every day moves to Courses.

**How the screens connect.**

- Forecast's action card has **Plan this week**, which opens This week.
- Forecast's **Heads up** and **Busiest weeks** rows open Courses.
- Tapping a bar on Forecast opens that week's assignments under the strip. Tapping it
  again closes them.
- This week's **Later this semester** row opens Forecast, where each later week has
  its own bar.
- **+ Syllabus** on Courses opens Add a syllabus, the one screen above the tabs.
- **Log out** (on Forecast, and on the loading and error screens) returns to Log in
  and drops the semester the app was holding.

The tabs keep the addresses the screens had before (`/` and `/week`), so nothing that
linked to them changed.

**Why the forecast is the first screen.** It is derived entirely from setup inputs
01 to 03 (see PRODUCT_DESIGN.md §2), so it is useful in week one before the student has
entered anything ongoing. Opening on the thing that works with no user data is what
makes the app worth returning to.

---

## 4. Screen 1: Forecast

**Route:** `/` · **Purpose:** how heavy is the rest of my semester, where is the next
heavy week, and what should I start.

### Regions, top to bottom

| Region | Content | Why it is here |
|---|---|---|
| Header | The term ("Fall 2026"), the title, a **Week 3 of 15** chip under it (US-46), the load pill, and Log out | Says which week it is at a glance, and how this week sits in one word before any number |
| Week figures and strip | Work this week against allocated time, the next heavy week, and 15 bars with a dashed allocated time line | The signature view. The only place the scale of a whole semester is visible |
| Week detail | That week's assignments and hours, shown only after a bar is tapped | Details on demand, so the screen starts uncluttered |
| Action card | The one thing to start, then why, then **Plan this week** | Turns the forecast into something the student can act on today |
| Summary rows | **Heads up:** how many courses get busy in the next few weeks. **Busiest weeks:** the course with the busiest single week. Both open Courses | The rest is one tap away, not on screen |

### The load pill

One word for this week: **Light** (at or below two-thirds of allocated time), **Busy** (up
to allocated time) or **Heavy**. A dot and a light tint carry the load colour; the word is
in ink, because the load colours are too light to read as small text. The same pill
heads This week.

### The week strip

Bar height is projected hours relative to the tallest week or the allocated time, whichever
is higher, so the chart always fills its space and the allocated time line is always on it.
The dashed line sits at the student's weekly allocated time, which makes "over the line"
literal rather than a colour the user has to learn.

The selected week's bar is outlined: the current week until another bar is tapped.
The current week's axis number is always in the accent colour, with **Now** written
under it (US-46), so it does not rely on colour alone. The next week over allocated time is
marked on the axis in the warning colour, so the two weeks that matter are findable
without counting.

The same **Week 3 of 15** chip sits under the title on This week and Courses too, so
every tab says which week it is. Professor Norman missed the old small grey line above
the title (#161).

<img src="ui/screenshots/us-46-forecast-before.png" alt="Forecast before: the week was only a small grey line above the title, and week 3 on the strip was marked only by colour" width="200">
<img src="ui/screenshots/us-46-forecast-after.png" alt="Forecast after: a Week 3 of 15 chip under the title, and Now under week 3 on the strip" width="200">

Under the strip, one line says what the dashed line is: "Dashed line: 15 hours a week,
for every week", with a **Change hours a week** button beside it (#354).

### Changing the hours a week (US-32)

The allocated time is the student's own number, not a fixed threshold, so it has to be
theirs to change. **Change hours a week** opens a box under the strip with the current hours in it,
already selected so typing replaces them.

- **Whole hours, 1 to 80.** Anything else ("0", "12.5", "abc") says "Enter whole hours
  from 1 to 80." and keeps nothing.
- **Nothing moves while the student types.** The forecast changes only on **Save**,
  the same rule as reviewing a syllabus before adding it.
- **Save keeps the hours first, then redraws.** On the server (`PATCH /semester`), so
  they are still there after a reload. Every comparison against allocated time follows: the
  line, the bar colours, the load pill, the next heavy week and how long the heavy stretch lasts,
  the action card, the Heads up count, "/ 20 hrs" on This week, and the heavy weeks on
  Courses (a course stands out when it needs more than 30% of the hours).
- **A save that fails changes nothing.** The box stays open with "Could not save. Your
  hours a week are still 15." **Cancel** closes it the same way.
- **With no server** (the sample-data switch), the new hours are kept on the device
  until the app is opened again.

<img src="ui/screenshots/us-32-1-before.png" alt="Forecast at 15 hours a week: Busy, with Change under the strip" width="200">
<img src="ui/screenshots/us-32-2-editing.png" alt="The box under the strip, with 20 typed in, Save and Cancel" width="200">
<img src="ui/screenshots/us-32-3-after.png" alt="Forecast at 20 hours a week: Light, the line higher, fewer red weeks, and You've allocated 20" width="200">
<img src="ui/screenshots/us-32-4-save-failed.png" alt="The box after a failed save: Could not save. Your hours are still 20." width="200">

**One week's own hours (#148).** Some weeks differ: 10 hours this week, 20 next. Tapping
a week's bar opens its detail. The header puts the work against the hours set aside
("Week 6 · 27 of 15 hours"); right under it, "Week 6: 15 h" sits beside "Every week: 15 h",
then a **Change hours for week 6** button, then the assignments. The button opens "Hours for
week 6 only" and says the other weeks stay at the hours a week. Saving other hours gives that
week its own: its line on the chart is drawn in the accent colour with its number above
("30 h"), its bar is coloured against them, and the next heavy week, the heavy stretch, the
action card and the notices on Courses use them. The chip then reads "Week 6 only: 30 h",
with **Go back to 15 hours a week** under the button. "Saved" shows for a moment, as after
other saves. The hours a week themselves do not change, and the same rules apply: whole
hours, 1 to 80, saved first, and a failed save changes nothing.

**Two names, never mixed (#354).** In usability test 2 a participant asked to change week 5
changed an assignment's hours instead, and never tapped the small **Change** after the
week's sentence. So the two numbers are named differently on every screen: "hours a week"
for the dashed line (Settings, the welcome step, the chart) and "hours for week N" for one
week. An assignment's own number stays "Estimated hours". The words live in
`client/src/lib/hours-words.ts`. The two buttons also differ by icon: a repeat icon on
**Change hours a week**, a one-day calendar on **Change hours for week N**. Until the student
first opens a week, a line under the chart says "Tap a bar to see a week or change just its
hours"; once they have, it stays gone on that device.

<img src="ui/screenshots/148-week-before.png" alt="Week 6 tapped: 27 hours of work against the weekly 15, so week 6 is the next heavy week, with You set aside 15 hours in week 6, your weekly number, and Change" width="200">
<img src="ui/screenshots/148-week-after.png" alt="Week 6 given 30 hours: the dashed line steps up at week 6, its bar is no longer red, the next heavy week is week 7, and Use my weekly hours appears" width="200">

### The action card

It leads with the action, not the problem: **"Start studying for Midterm 1 in week 5."** Under it,
the hours that assignment takes, what the heavy week needs against what the student
has, and how long the heavy stretch lasts. It is the only solid-colour card in the
app, so it reads as the thing to act on.

This is the one place on Forecast that tells the student to do something. It is
deliberately singular; a list of recommendations would be another list.

### What moved off this screen

| Was on the Semester screen | Now |
|---|---|
| Heads-up notices, syllabus reminder, busiest-course summary, course chips | Courses tab, with a summary row on Forecast |
| The selected week's assignments, always shown | Shown when a bar is tapped |
| Coming up (a grid of the next four assignments) | Removed. This week lists the next two weeks, and any later week opens from its bar |
| See this week button | The tab bar |
| Log in link | Log in is now the front door, and Log out is in the header |

### States

| State | What the screen shows |
|---|---|
| Heavy week ahead | Action card present, with its week marked on the axis |
| No heavy weeks ahead | A calm card: "No heavy weeks ahead. Every week left fits in your 15 hours" |
| No notices coming up | Heads up reads "Nothing in the next 3 weeks" |

---

## 5. Screen 2: This week

**Route:** `/week` · **Purpose:** what should I do now, and a way to mark it done.

### Regions, top to bottom

| Region | Content |
|---|---|
| Header | The week, the title and the load pill |
| Week figures | Work this week against allocated time, and the count of items left |
| Task groups | Outstanding work under **Overdue**, **Due this week** and **Next week** |
| Completed | A collapsed line, "Completed (2)", that opens the finished work so it can be undone |
| Later this semester | A row counting the work due after next week, which opens Forecast |

### Grouping and ordering

Work is grouped by urgency band first, then ordered within each band by soonest due,
then by the larger job, then alphabetically. The last tiebreaker exists so the order
never shifts unpredictably between renders.

Ordering is a UI decision with real consequences: a four-hour project and a
ten-minute reading due the same day are not equally urgent, so size breaks the tie
after date.

Grouping also constrains the "Start this week" flag, which appears only on work that is not
yet due but whose backward-planned start week has arrived. Inside the Due this week
group it would be true of everything and would stop meaning anything.

### Rows, not cards

Two arrangements were drawn in [`docs/design/ui/screens.html`](ui/screens.html): one row per
assignment, or square cards in two columns. Rows shipped. A heavy week is when the
list is longest, and cards would halve the number of items visible without
scrolling.

### An assignment's details (US-44)

Tapping an assignment's tile or words opens its details; a › after the title says it
opens. The tick circle still only marks it done. The details show the title, the
course, the due week ("overdue" when it has passed), the weeks a long task is worked
on, its kind, whether it is done, and its hours. One card corrects the **due week**
and **hours** with one **Save**: the same rules as the server, only what
changed is sent, it is saved before the forecast changes, and a failed save changes
nothing and says why. **Add estimate** on a row is saved on the server the same way.
The title, course and kind are not editable here; renaming is left out for now.

<img src="ui/screenshots/us-44-week-rows.png" alt="This week: each assignment with a › after its title, showing it opens" width="200">
<img src="ui/screenshots/us-44-details-saved.png" alt="Problem set 1's details after moving it to week 4: Saved. Your forecast uses these details now." width="200">

### Marking work done

A circle with a tick inside, not a labelled button. The tick says what tapping does,
and the circle reads as a state to toggle rather than an action competing with the
assignment title for attention. A finished item moves to Completed, where a filled
tick puts it back (US-31), so a mistaken tap is never permanent.

### Item states

| State | Treatment |
|---|---|
| Overdue | Grouped under Overdue; the week it was due shown in the warning colour |
| Start this week | Flagged in the accent colour on work not yet due |
| No estimate | No hours shown; an **Add estimate** link in their place |
| Done | Moves to Completed; its filled tick undoes it |
| Nothing left | Replaces the groups with a single confirming message |

---

## 6. Screen 3: Courses

**Route:** `/courses` · **Purpose:** reference about each course, and what is coming
up in them. Nothing here needs acting on every day, which is why it is not on
Forecast.

| Region | Content |
|---|---|
| Header | The number of courses and the term, the title, and **+ Syllabus** |
| Your courses | One card per course: code and name, an attendance pill ("3 absences", "0 left" or "no policy"), a small 15-week strip of that course's own hours with its heavy weeks in the warning colour, and a line naming its busiest weeks in words |
| Heads up | One card per notice in the next 3 weeks, drawn like a calendar entry with the week |
| Reminder | Keep each syllabus up to date, with Dismiss |

"No policy" is deliberately different from "0 left": one means the course does not
limit absences, the other means the student has used them all.

---

## 7. The screens around the tabs

### Log in

Email and password, with Show and Hide for the password, and a check that the email
looks like one. There are no accounts yet, and the screen says so: *"No accounts yet:
any email and password open the app on this device. Real sign-in comes later."* The
semester is loaded only after signing in, so a server that is down never hides the
Log in screen.

### Add a syllabus

Reached from **+ Syllabus**. The student picks a course, then uploads the syllabus as
a PDF (US-29) or pastes its text (US-28), and **Find assignments** lists what was
found. A soft accent banner introduces the review: **What we found. Check it before
it reaches your forecast.** An ASSIGNMENTS section header carries the found count,
with the chosen course on the context line below. Each assignment sits in a rounded
surface card with an editable title, visibly labelled Week and Hours fields and a
quiet Remove action. Fields and Remove have at least 44-pixel touch targets. A check
marks a valid draft; a warning marks one that needs review. The status has a screen
reader label, and hints and errors pair an icon with words. A duplicate is a review
hint and never blocks adding.

Below **Add to semester**, a short line names missing weeks or other invalid drafts;
it disappears when the drafts pass the existing checks. Add still validates and
saves in the same way (US-30), so reviewing never changes the forecast. The
**Also found in the syllabus** card groups GRADE WEIGHTS and POLICIES into
label-and-value rows. It keeps the notice **For your information. These are not
saved yet.** Saving these extras is outside this screen's scope.

### Loading and error

While the semester is on its way from the server, a spinner and "Loading your
semester". If it cannot be loaded, "Could not load your semester", the reason, and
**Try again**. Both offer **Log out**, because they stand in for the whole app until
the semester arrives, and a phone that cannot reach the server would otherwise have
no way out.

---

## 8. The core interaction

One gesture carries the product.

```
tap the tick  →  task leaves the list
              →  this week's hours drop
              →  the bar on Forecast gets shorter
```

All three follow from one field changing. The student is never told they were
rewarded; they see less work than before.

This is also why every screen reads from one shared source rather than each loading
its own copy. Without that, the third effect would not happen, and the loop would
not exist.

---

## 9. Visual language

### Words we use

One plain term names each idea. Wording will be discussed at the next team meeting.
Hours remain the input and the explanation. Week summaries put the plain word first,
including the spoken Forecast figure: "This week: busy, 12 of your 15 allocated hours".
Calculations, layout and internal names stay the same.

| Term | What it means | Replaces | Where it appears |
|---|---|---|---|
| **Your allocated time** | The hours you set aside for schoolwork each week (your weekly hours, or the hours you set for one week) | "capacity", "free" | Hours editor ("Hours you set aside each week"), the week editor, the Forecast card, the week figures |
| **Light / Busy / Heavy** | How full a week is against your allocated time. Light: up to two-thirds of it. Busy: up to all of it. Heavy: more than it | "Fits / Busy / Over" | The pill on Forecast, the week strip's colours |
| **Heavy week** | A week that needs more than your allocated time | "wall", "crunch", "over capacity" | "Next heavy week: week 6" in the figures; the Forecast card ("Next heavy week · week 6", "Weeks 5 to 7 need more than your allocated time", "No heavy weeks ahead") |
| **Busiest week** | The week a single course has the most work | "difficulty spike", "Course spikes", "Heaviest", "peak", "No heavy weeks" on course cards | Forecast row "Busiest weeks" ("CS 262 is busiest in week 6"), course cards ("Busiest in weeks 6 and 9" / "No standout weeks"), the Heads up cards |
| **Start studying for / Start reading / Start working on** | When to begin a big assignment so it's done before its heavy week. The verb follows the assignment's kind: exams "studying for", reading "reading", everything else "working on" | "Start Midterm 1 in week 5" | The Forecast card; the tag on This week becomes "Start this week" |
| **Work this week** | The hours of work in the current week: what's due, plus this week's share of longer assignments | "Landing this week", "hours land this week" | The This week tab's figure |
| **Heads up** | Kept. Courses that get busy soon | | Forecast and Courses; the detail becomes concrete, e.g. "2 courses get busy in the next 3 weeks" |



Defined in [`client/src/theme.ts`](../../client/src/theme.ts) so the screens cannot
drift apart.

### Three colour systems, and when each applies

The interface uses colour for three separate jobs. Keeping them apart is what stops
the screens becoming noisy as more is added.

| System | Job | May be used for |
|---|---|---|
| Interface | Structure and action | Backgrounds, text, rules, the action card, buttons, the active tab |
| Load bands | How a week sits against allocated time | Bars, axis markers, the load pill's dot and tint, attendance dots, heavy weeks in a course's strip |
| Categories | What kind of work an assignment is | Category tiles |

No element takes colour from more than one system. A category tile never changes with
load; a bar never changes with category.

### Interface palette

| Token | Value | Role |
|---|---|---|
| `bg` | `#F3F6F6` | Page ground |
| `surface` | `#FFFFFF` | Cards, rows and the tab bar |
| `ink` | `#16202A` | Primary text |
| `muted` | `#5A6A72` | Secondary text |
| `faint` | `#677276` | Labels, axis numbers, placeholders, inactive tabs |
| `rule` | `#DCE4E4` | Dividers and borders |
| `accent` | `#1F5C6B` | The action card, primary buttons, links, "Start this week", the active tab |
| `accentSoft` | `#E2EDEF` | Accent backgrounds |

**Every text colour meets WCAG AA,** a contrast of at least 4.5 to 1, on both `bg`
and `surface`. A test (`client/src/__tests__/contrast.test.ts`) measures each pair, so
a colour change that makes text hard to read fails the build. `faint` used to be
`#93A3A8`, which measured 2.4 to 1 on `bg`.

### Dark Mode
By default the app follows the phone's own Light or Dark setting, and changes the moment the phone does. A switch with a sun on one side and a moon on the other sits at the top of every tab, on the line with the term (and on the empty screens). It shows what the app looks like now; turning it on or off chooses Dark or Light, which then wins over the phone, and the phone's own alerts and keyboard follow it too. The choice is kept on the device, so the app opens the way it was left. It shares the top line with the term so it doesn't squeeze the title, which already has the load pill, Help and Log out beside it.

The accent and load colours are lighter in dark mode so they still read on a dark ground. Because the accent is light, text on it (buttons, the teal card) turns near-black. Category colours do not change: the tiles carry white letters, which read on those colours on either ground. The same contrast test covers both palettes.


### Load bands

A week's colour is a function of its hours against the student's own allocated time, not a
fixed threshold:

| Band | Condition | Word | Token | Value |
|---|---|---|---|---|
| Light | at or below two-thirds of allocated time | Light | `calm` | `#3F7F6E` |
| Busy | above two-thirds, at or below allocated time | Busy | `moderate` | `#B8912A` |
| Heavy | above allocated time | Heavy | `heavy` | `#A93F30` |

A week exactly at allocated time reads as Busy. It still fits.

The load colours are for shapes (bars, dots, tints), not small text. `moderate` is
2.7 to 1 on `bg`, which is enough for a bar but not for a word.

### Category palette

| Category | Tile | Value | Covers |
|---|---|---|---|
| Exam | `EX` | `#7B3F6E` | Midterms, finals, and quizzes that require study |
| Project | `PJ` | `#35507F` | Multi-week builds, demos, and presentations |
| Problem set | `PS` | `#2E6B5A` | Problem sets and short graded exercises |
| Reading | `RD` | `#6E5A2E` | Readings and reading responses |
| Writing | `WR` | `#8A4A35` | Essays, reports, and written deliverables |
| Lab / homework | `HW` | `#46607A` | Labs and routine weekly homework |

### Headers, cards and icons

Every tab screen draws the same header: a small line of context above (the week, or
the term), a large title, and on the right what that screen needs at hand (the load
pill and Log out on Forecast, the load pill on This week, **+ Syllabus** on Courses). Sections inside a screen are cards on the page ground; there are no
coloured side stripes.

Icons come from Ionicons (`@expo/vector-icons`). A tab's icon is filled while its tab
is open and outlined otherwise.

### Spacing and shape

A single spacing scale of 4, 8, 16, 24 and 32. Cards have a corner radius of 14, rows
and small controls 6, and pills are fully round. Layout uses gaps between siblings
rather than per-element margins, so spacing stays even as content changes.

---

## 10. Categories

Every assignment carries exactly one category from the fixed set in §9. The category
sets the colour and the two-letter tile used wherever that assignment appears.

**Where categories come from.** They are assigned at intake, when a syllabus is read.
This is the model's job, and it fits the split in PRODUCT_DESIGN.md §1 exactly: the model
decides the shape of the data, code decides the numbers. A category is a label, not a
figure, so nothing about the count depends on the model getting it right.

**The set is fixed and small.** Six is enough to tell work apart without becoming a
taxonomy nobody maintains. A fixed set is also what lets colour stay meaningful
across screens: if categories were open-ended, colour would stop carrying information.

**When the category is unknown.** An assignment the model cannot classify is not a
failure state. It takes a neutral tile in `faint` with no letters, keeps every other
property, and sorts normally. The student can set the category by hand.

---

## 11. Difficulty

The three-bar meter and the hours beside it report **the time students recorded for
that assignment in previous semesters**. It is not a judgement of how hard the work is
and it is not generated. One bar is light, two moderate, three heavy, measured
relative to the student's weekly allocated time.

This obeys "the count must be true": the figure is computed from recorded data, so
where there is no data there is no meter. An assignment nobody has reported hours for
shows its title and course and nothing else.

**This depends on data that does not exist yet.** Crowd-sourced hours arrive in phase
4 of the PRODUCT_DESIGN.md roadmap. Until then the meter has nothing to draw, and the
interface shows it absent rather than populated from the fixture. What the prototype
demonstrates and what the product can currently do should not differ.

---

## 12. Accessibility

**Colour is never the only signal.** The load pill says Light, Busy or Heavy in words,
the action card states the week and the hours, the allocated time line is a dashed rule
rather than a colour change, every bar carries a label naming its week and hours,
every course strip has a line naming its busiest weeks, and every category tile carries two
letters as well as a colour.

**Text is readable.** Every text colour meets WCAG AA on both backgrounds, checked by
a test (§9). Tab labels sit in a bar tall enough to show them whole.

**Every bar is labelled** as "Week N, H hours" for screen readers, rather than being
an unlabelled shape.

**Actions are labelled by what they do**, including the item they act on, so "Mark
Sprint 2 Demo done" rather than "Done" alone, and "Log out student@example.edu".
The done and undo ticks are checkboxes to a screen reader, with their state.

**There is always a way out.** Log out is on Forecast, and on the loading and error
screens that stand in for the app until the semester arrives.

**Touch targets need checking.** The category tile is small and its lettering
smaller. The ticks have extra hit area around them, but they and the tile should be
measured against minimum touch target guidance before this ships to anyone outside
the team.

---

## 13. Not designed yet

Deliberately out of scope for this phase. Each maps to a roadmap phase in PRODUCT_DESIGN.md §9.

| Screen or state | Waits on |
|---|---|
| Course detail, reached from a course card | Phase 2 |
| Setup: calendar link | Phase 2 to 3 |
| Real sign-in, with accounts | US-19 |
| The "how long did that take?" prompt after done | Phase 4 |
| Notification content and timing | Phase 5 |
| "Is this still accurate?" confirmation prompts | Phase 6 |
| Empty state for a student with no courses yet | Setup existing |

---

## 14. Before and after

The same sample semester (Fall 2026, week 3), on a phone-sized screen, before and
after Option A. The screenshots are in [`docs/design/ui/screenshots/`](ui/screenshots/).

### Before: one Semester screen, and This week

The Semester screen, shown at its full length: everything in one scroll.

<img src="ui/screenshots/before-semester-full.png" alt="The old Semester screen at full length: figures and strip, heavy week card, three heads-up notices, reminder, the week's assignments, Coming up, busiest weeks for each course, course chips, and See this week" width="260">
<img src="ui/screenshots/before-week.png" alt="The old This week screen with empty circles to mark work done" width="260">

### After: Log in, then three tabs

<img src="ui/screenshots/after-login.png" alt="The Log in screen" width="200">
<img src="ui/screenshots/after-forecast.png" alt="Forecast: header with the Busy pill, figures and strip, the action card, and the Heads up and Busiest weeks rows" width="200">
<img src="ui/screenshots/after-week.png" alt="This week: header with the Busy pill, figures, and the work grouped as Overdue, Due this week and Next week, with ticks to mark it done" width="200">
<img src="ui/screenshots/after-courses.png" alt="Courses: one card per course with attendance and a strip of that course's hours" width="200">

### What we found screen (#146)

Captured in Expo Web at 390 x 760 using untouched main `f84ed61` for the before
image. The local server uses its memory store, a made-up account and a fake model
that returns four assignments, four weights and two policies. No real AI service or
saved student data is used. The after images show different scroll positions of the
same review layout. In the good case, the missing week is filled and duplicate
titles are edited; the warning case keeps the original reading.

<img src="ui/screenshots/146-1-before.png" alt="Before: plain assignment outlines below the syllabus input, with a duplicate hint and a blank week" width="200">
<img src="ui/screenshots/146-2-after-good.png" alt="After: What we found banner, assignment count and valid cards with checks and labelled fields" width="200">
<img src="ui/screenshots/146-3-after-needs-attention.png" alt="After: course mismatch notice, duplicate hint and missing-week hint with warning status icons" width="200">
<img src="ui/screenshots/146-4-after-extras.png" alt="After: grade weights and policies marked as not saved, with the Add button explaining that one assignment needs a week" width="200">
<img src="ui/screenshots/146-6-after-long-title.png" alt="After: a long assignment title wraps without hiding its status or the Week, Hours and Remove controls" width="200">

### Plain words (US-43)

The current Forecast and This week screens, captured at 390 x 760 in Expo Web with
the existing sample-data switch. The layout and calculations are unchanged. Older
screenshots above keep their original files and may still show earlier wording.

<img src="ui/screenshots/158-forecast.png" alt="Forecast with Busy, Next heavy week, the studying start action and allocated hours" width="200">
<img src="ui/screenshots/158-this-week.png" alt="This week with Busy and the Work this week figure" width="200">

---

## 15. Open questions

- **Dark mode.** The palette is light-only, and there are three colour systems to
  carry across. Worth deciding before more screens exist.
- **Whether the difficulty meter appears at all in this phase**, given §11. Showing it
  from fixture data would demonstrate something the product cannot yet do.
- **How the week strip behaves beyond 15 weeks.** Fifteen bars fit comfortably;
  thirty would not.
- **What the course cards open.** They are not tappable yet; course detail (§13) is
  the natural target.

## Empty semesters

With no courses, Forecast, This week and Courses each show what they are for (#316): a small example picture marked "Example" (Forecast: bars against the dashed line with a heavy week; This week: three assignments in the order to start them; Courses: three courses with their busiest week), a headline ("See your heavy weeks coming", "Know what to start first", "All your courses in one place") and one sentence. Below it are the same tiles as the last welcome step, the fastest first: Link Moodle calendar (filled, "Fastest"), Add a course, Add a syllabus and Try a sample semester. The button says Loading sample semester while waiting and blocks repeated taps across tabs. A successful load replaces the shared semester; a refusal leaves the empty screen with the server's message and lets the student try again. If a semester already exists, it is loaded instead. The offline fixture keeps its existing behavior and never offers the server action.

Syllabus says Add a course first and offers Add a course directly, without a course picker or upload controls. Empty Forecast, This week and Courses also offer Add a course beside the sample action. The course action waits while a sample is loading and is hidden in sample-data mode.

## Adding a course

Courses offers **Add a course** separately from **Syllabus**. The new screen
starts with a code-or-name search. Results show the code, full name and either
Join or Already yours. Nothing is joined by searching. Create a new course
opens code and name fields, with the search text prefilled as the code. If
that code already exists, the existing course is shown with an explicit Join
action. Saving first updates the shared semester and then returns to the
previous screen. Failures stay on screen with the server's explanation.

Sample-data mode hides the Courses entry point and explains the server
requirement if the route is opened directly. The screen is in the signed-in
stack with the title Add a course and the back title Back.

## App icon

Five rounded weekly bars stand for the shape of a 15-week semester. The line is the hours a student has available; one week breaks through it to show a heavy week. The symbol has no words because the app name is not final.

The palette uses the theme tokens: calm `#3F7F6E`, moderate `#B8912A`, heavy `#A93F30`, accent `#1F5C6B` and accentSoft `#E2EDEF`.

| File in `client/assets/images/` | Use | Size |
|---|---|---|
| `icon.png` | iOS and the default app icon | 1024 x 1024 |
| `android-icon-foreground.png` | Android adaptive foreground | 512 x 512 |
| `android-icon-background.png` | Android adaptive background | 512 x 512 |
| `android-icon-monochrome.png` | Android themed icon, tinted by the launcher | 432 x 432 |
| `splash-icon.png` | White symbol on the accent splash background | 512 x 512 |
| `favicon.png` | Browser tab icon | 48 x 48 |

The splash plugin displays its image at width 120 on `#1F5C6B`. The approved sheet below retains its earlier 76-wide splash example; it records the chosen artwork, while `client/app.json` sets the final splash size.

![Approved app icon sheet](ui/logo/preview.png)

The master colour and monochrome symbols, every platform SVG and the generator are in `docs/design/ui/logo/`. To rebuild from that folder in PowerShell without adding a repository dependency:


```powershell
npm install --prefix "$env:TEMP\crunch-week-logo-renderer" --no-save --package-lock=false @resvg/resvg-js@2.6.2
$env:NODE_PATH = "$env:TEMP\crunch-week-logo-renderer\node_modules"
node .\build.js
```

Generated files go to the ignored `out/` folder beside the script. Its six platform PNGs can be copied to `client/assets/images/`. Preview rendering uses system fonts, so text on the sheet can vary on another machine. The shorter `npx -p @resvg/resvg-js@2.6.2 node build.js` command did not resolve the package here; the temporary install above was verified instead.


## First run (US-47)

A new account sees a short welcome once, right after Create account succeeds. It is a full screen over the tabs, with no header: a "Step 1 of 3" line, Skip at the top right on steps 1 and 2, and one card per step.

| Step | Heading | What it does |
|---|---|---|
| 1 | Plan your weeks before they get heavy | Two sentences: the app adds up the hours assignments need, week by week, and shows the student's heavy weeks (the ones that need more than their allocated time) and when to start. Next. |
| 2 | How many hours do you set aside for schoolwork each week? | The student's allocated time, in the weekly hours box from US-32, filled with the current hours: whole hours, 1 to 80 (the same rule and messages as the Change box on Forecast). Save and continue keeps them; the same number just moves on; a failed save stays on the step and says the hours have not changed. |
| 3 | Add your first course | A course comes first, then its syllabus, so the button is Add a course (the empty screens use the same order). Later closes the welcome. A line says where to find it again. |

- **Skip and Later** close the welcome and go back to where the student was, which after sign-up is Forecast's empty screen.
- **Reopening:** a ? icon beside Log out on Forecast and on the empty screens (accessibility label "How Crunch Week works") opens the same three steps. The app has no Settings screen yet, so Help lives in the header.
- **Once:** it opens only after Create account, never after Log in or when a kept session opens the app. The app remembers it in the session, not on the phone: an account is only created once, so there is nothing to look up later. If a later version also shows it to students who signed up elsewhere, a per-account flag can move to the server with the tables (#127).
- **Words:** the welcome uses the terms in "Words we use" (§9, US-43): **allocated time** and **heavy week**, and "Hours you set aside each week" for the hours box, the same label as the Change box on Forecast.