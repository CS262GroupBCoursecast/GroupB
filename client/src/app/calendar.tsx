import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BusyLabel, BusyPanel } from '../components/Busy';
import { CourseChoiceCard } from '../components/CourseChoiceCard';
import { calendarCourseKey, groupCalendarRows } from '../lib/calendar-courses';
import { CalendarChanges } from '../components/CalendarChanges';
import { DraftBlocker, DraftNotice } from '../components/DraftCard';
import { ImportReview, ReviewGroup } from '../components/ImportReview';
import { ImportStepHeader } from '../components/ImportStepHeader';
import {
  addCalendarEvents,
  CalendarChange,
  CalendarEnrichment,
  CalendarProposal,
  CalendarProposals,
  fetchCalendarChanges,
  fetchCalendarEvents,
  NewCalendarTask,
} from '../lib/api';
import { checkDraft, Draft } from '../lib/review';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles } from '../theme';
import { weeksIn } from '../lib/types';

/** One event under review: the draft the student edits, and what it came from. */
type Row = {
  eventId: string;
  draft: Draft;
  /** The course it goes in, or null until the student places it. */
  courseId: string | null;
  /** True while courseId is the server's match, not the student's choice. */
  matched: boolean;
  /** Moodle's own name for the event's course, shown so events from different classes can be told apart. */
  moodleCourse: string | null;
  alreadyInSemester: boolean;
  /** #318: the student kept it although it looks like one they already have. */
  kept: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const toRow = (p: CalendarProposal): Row => ({
  eventId: p.eventId,
  draft: { title: p.title, week: String(p.dueWeek), hours: '' },
  courseId: p.courseId,
  matched: p.courseId !== null,
  moodleCourse: p.moodleCourse?.trim() || null,
  alreadyInSemester: p.alreadyInSemester,
  kept: false,
});

/**
 * #263: events from one Moodle course share a course. When the rows of a
 * group match exactly one course, every row in the group gets it; when they
 * match none or several, the student chooses once for the whole group.
 */
const placeByCourse = (rows: Row[]): Row[] => {
  const matches = new Map(groupCalendarRows(rows).map((group) => {
    const ids = [...new Set(group.rows.map((row) => row.courseId).filter((id) => id !== null))];
    return [group.key, ids.length === 1 ? ids[0] : null];
  }));
  return rows.map((row) => {
    const courseId = matches.get(calendarCourseKey(row)) ?? null;
    return { ...row, courseId, matched: courseId !== null };
  });
};

/** #318: an event that names no course in Moodle and matched none starts skipped. */
const unnamedUnplaced = (rows: Row[]) =>
  groupCalendarRows(rows).filter((group) => group.label === null && group.rows[0].courseId === null).map((group) => group.key);

/**
 * US-49 (#165): review the events from a saved Moodle calendar before they
 * become tasks, the same way a syllabus is reviewed (US-30).
 *
 * Each event arrives with its title, its semester week and, when it could
 * be matched, its course. Events carry no hours, so tasks arrive without an
 * estimate unless the student types one (US-13). Nothing is saved until Add.
 *
 * #318: in two steps. Step 1 settles each Moodle course once (#263): use a
 * course the student has, add one from the catalog, or skip it. Step 2 shows
 * the assignments grouped under their course with one "Add all", or every
 * card to go through one by one. A possible duplicate is something to check:
 * Add all waits until the student removes it or keeps both.
 *
 * US-50 (#166): above them, deadlines that changed in Moodle since they were
 * added (moved or removed), each waiting for Accept or Keep mine.
 *
 * #254: an event the student removes is sent as skipped when they press Add
 * (or Skip, when they removed every event), so it is not offered again.
 * Events skipped before can be shown again and added. A course skipped in
 * step 1 is only left out of this import.
 */
export default function CalendarScreen() {
  const { semester, addCourse, addTasks, replaceTasks, removeTasks } = useSemester();
  const [loaded, setLoaded] = useState<CalendarProposals | null>(null);
  const [changes, setChanges] = useState<CalendarChange[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  /** Events removed from the list since the last save, sent as skipped (#254). */
  const [removed, setRemoved] = useState<string[]>([]);
  const [showedSkipped, setShowedSkipped] = useState(false);
  const [enrichments, setEnrichments] = useState<CalendarEnrichment[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Problems found on Add, by event id. */
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingCourse, setSavingCourse] = useState(false);
  /** #318: Moodle courses (group keys) left out of this import. */
  const [skippedKeys, setSkippedKeys] = useState<string[]>([]);
  const [step, setStep] = useState<1 | 2>(1);
  const [cards, setCards] = useState(false);
  const [open, setOpen] = useState<string[]>([]);
  const styles = useStyles(makeStyles);

  useEffect(() => {
    let cancelled = false;
    // Both read the same calendar; a link that stopped working fails both, with one message.
    Promise.all([fetchCalendarEvents(), fetchCalendarChanges()])
      .then(([result, changed]) => {
        if (cancelled) return;
        const placed = placeByCourse(result.proposals.map(toRow));
        setLoaded(result);
        setChanges(changed?.changes ?? []);
        setEnrichments(result.enrichments ?? []);
        setRows(placed);
        setSkippedKeys(unnamedUnplaced(placed));
      })
      .catch((error: Error) => {
        if (!cancelled) setLoadError(error.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const code = (id: string | null) => semester.courses.find((c) => c.id === id)?.code ?? '';
  const taskTitle = (taskId: string) => semester.tasks.find((t) => t.id === taskId)?.title ?? 'an assignment';
  const busy = saving || savingCourse;

  // Accept the shown descriptions (#248): copy each event's description onto
  // its existing task, then update those tasks locally so the detail shows it.
  const acceptDescriptions = async (kept: CalendarEnrichment[]) => {
    if (kept.length === 0 || busy) return;
    setSaving(true);
    try {
      await addCalendarEvents([], kept.map((e) => ({ eventId: e.eventId, taskId: e.taskId })));
      const byTask = new Map(kept.map((e) => [e.taskId, e.description]));
      replaceTasks(
        semester.tasks.filter((t) => byTask.has(t.id)).map((t) => ({ ...t, description: byTask.get(t.id) }))
      );
      setEnrichments((current) => current.filter((e) => !kept.includes(e)));
      setStatus(`Added a description to ${plural(kept.length, 'assignment', 'assignments')}.`);
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const clearProblems = () => {
    setErrors({});
    setStatus(null);
  };

  const edit = (eventId: string, field: keyof Draft, value: string) => {
    setRows((current) => current.map((row) => (row.eventId === eventId ? { ...row, draft: { ...row.draft, [field]: value } } : row)));
    setErrors(({ [eventId]: _fixed, ...rest }) => rest);
  };

  const place = (key: string, courseId: string) => {
    setRows((current) => current.map((row) => calendarCourseKey(row) === key ? {
      ...row, courseId, matched: false, kept: false,
      alreadyInSemester: semester.tasks.some((task) => task.courseId === courseId &&
        task.dueWeek === Number(row.draft.week) && task.title.trim().toLowerCase() === row.draft.title.trim().toLowerCase()),
    } : row));
    setSkippedKeys((current) => current.filter((k) => k !== key));
    clearProblems();
  };

  const skipCourse = (key: string) => {
    setSkippedKeys((current) => (current.includes(key) ? current : [...current, key]));
    clearProblems();
  };

  const undoSkip = (key: string) => {
    setSkippedKeys((current) => current.filter((k) => k !== key));
    clearProblems();
  };

  const remove = (eventId: string) => {
    setRemoved((current) => (current.includes(eventId) ? current : [...current, eventId]));
    setRows((current) => current.filter((row) => row.eventId !== eventId));
    setErrors(({ [eventId]: _gone, ...rest }) => rest);
  };

  const keep = (eventId: string) =>
    setRows((current) => current.map((row) => (row.eventId === eventId ? { ...row, kept: true } : row)));

  const included = rows.filter((row) => !skippedKeys.includes(calendarCourseKey(row)));
  const toCheck = included.filter((row) => row.alreadyInSemester && !row.kept);

  const add = async () => {
    if ((included.length === 0 && removed.length === 0) || busy || toCheck.length > 0) return;
    // Check every row first, so the student sees every problem at once.
    const problems: Record<string, string> = {};
    const ready: NewCalendarTask[] = [];
    for (const row of included) {
      const checked = checkDraft(row.draft, weeksIn(semester));
      if (!checked.ok) problems[row.eventId] = checked.error;
      else if (row.courseId === null) problems[row.eventId] = 'Choose the course this belongs to.';
      else ready.push({ eventId: row.eventId, courseId: row.courseId, ...checked.value });
    }
    setErrors(problems);
    if (ready.length < included.length) {
      setStatus('Fix the highlighted assignments first.');
      // Open the courses with something to fix.
      setOpen((current) => [...new Set([...current, ...included.filter((row) => problems[row.eventId]).map((row) => row.courseId ?? '')])]);
      return;
    }
    setSaving(true);
    try {
      const saved = await addCalendarEvents(ready, [], removed);
      addTasks(saved);
      const said: string[] = [];
      if (ready.length > 0) said.push(`Added ${plural(saved.length, 'assignment', 'assignments')} from your Moodle calendar.`);
      if (removed.length > 0) {
        said.push(`Skipped ${plural(removed.length, 'event', 'events')}. ${removed.length === 1 ? 'It' : 'They'} will not be offered again.`);
      }
      setStatus(said.join(' '));
      setRows([]);
      setRemoved([]);
      setErrors({});
      setSkippedKeys([]);
      setStep(1);
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loadError !== null) {
    return (
      <View style={styles.page}>
        <DraftNotice testID="calendar-load-error" error>
          {loadError}
        </DraftNotice>
      </View>
    );
  }

  if (loaded === null) {
    return (
      <View style={[styles.page, styles.center]}>
        <BusyPanel testID="calendar-loading" message="Reading your Moodle calendar…" />
      </View>
    );
  }

  const hidden = showedSkipped ? [] : (loaded.skipped ?? []);
  const notShown: string[] = [];
  if (loaded.alreadyAdded > 0) notShown.push(`${plural(loaded.alreadyAdded, 'event was', 'events were')} added before`);
  if (loaded.outsideSemester > 0) notShown.push(`${plural(loaded.outsideSemester, 'event falls', 'events fall')} outside weeks 1 to ${weeksIn(semester)}`);

  const courseGroups = groupCalendarRows(rows);
  const undecided = courseGroups.filter((group) => !skippedKeys.includes(group.key) && group.rows[0].courseId === null);
  const skippedLabels = courseGroups.filter((group) => skippedKeys.includes(group.key)).map((group) => group.label ?? group.rows[0].draft.title);
  const onStep2 = step === 2 && rows.length + removed.length > 0;

  // Step 2: one group per course, whichever Moodle courses went into it.
  const reviewGroups: ReviewGroup[] = [];
  included.forEach((row) => {
    const key = row.courseId ?? 'none';
    let group = reviewGroups.find((g) => g.key === key);
    if (!group) {
      group = { key, title: code(row.courseId) || 'No course', rows: [] };
      reviewGroups.push(group);
    }
    group.rows.push({
      id: row.eventId,
      index: rows.indexOf(row),
      draft: row.draft,
      duplicate: row.alreadyInSemester && !row.kept
        ? `Already in your semester: ${row.draft.title}, week ${row.draft.week} in ${code(row.courseId)}. Remove this one, or keep both if it is a different assignment.`
        : null,
      error: errors[row.eventId] ?? null,
    });
  });
  const checkCourses = [...new Set(toCheck.map((row) => code(row.courseId)))];

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <CalendarChanges
        changes={changes}
        onSettled={({ tasks, removedTaskIds }) => {
          replaceTasks(tasks);
          removeTasks(removedTaskIds);
        }}
      />

      {rows.length === 0 && removed.length === 0 &&
        status === null && changes.length === 0 && enrichments.length === 0 && (
        <Text testID="calendar-nothing-new" style={styles.text}>
          Nothing new in your Moodle calendar.
        </Text>
      )}

      {!onStep2 && rows.length > 0 && (
        <>
          <ImportStepHeader step={1} label="Courses" title="Which courses are these?"
            body={`Moodle found ${plural(rows.length, 'new assignment', 'new assignments')} in ${plural(courseGroups.filter((g) => g.label !== null).length, 'course', 'courses')}. Choose once per course.`} />
          {courseGroups.map((group) => (
            <CourseChoiceCard key={group.key} label={group.label} eventTitle={group.rows[0].draft.title}
              count={group.rows.length} courses={semester.courses} courseId={group.rows[0].courseId}
              matched={group.rows[0].matched} skipped={skippedKeys.includes(group.key)}
              disabled={busy} onBusyChange={setSavingCourse}
              onPlace={(id) => place(group.key, id)}
              onAdded={(course) => { addCourse(course); place(group.key, course.id); }}
              onSkip={() => skipCourse(group.key)}
              onUndoSkip={() => undoSkip(group.key)} />
          ))}
          <Pressable
            testID="calendar-next"
            accessibilityRole="button"
            accessibilityState={{ disabled: undecided.length > 0 || busy }}
            disabled={undecided.length > 0 || busy}
            onPress={() => { setStep(2); clearProblems(); }}
            style={[styles.button, (undecided.length > 0 || busy) && styles.off]}
          >
            <Text style={styles.buttonText}>Next: assignments</Text>
          </Pressable>
          {undecided.length > 0 && (
            <Text testID="calendar-undecided" accessibilityLiveRegion="polite" style={styles.under}>
              {`${plural(undecided.length, 'course still needs', 'courses still need')} a choice`}
            </Text>
          )}
        </>
      )}

      {onStep2 && (
        <>
          <Pressable testID="calendar-back-to-courses" accessibilityRole="button" disabled={busy}
            onPress={() => { setStep(1); clearProblems(); }} style={styles.link}>
            <Text style={styles.linkText}>Back to courses</Text>
          </Pressable>
          <ImportStepHeader step={2} label="Assignments"
            title={included.length > 0 ? `${plural(included.length, 'assignment', 'assignments')} to add` : 'Nothing to add'}
            body={included.length > 0
              ? 'Moodle has no hours, so add them now or later. Open a course to check its list.'
              : 'Every course is skipped. Go back to choose one, or save the events you removed.'} />
          <ImportReview groups={reviewGroups} cards={cards} open={open} disabled={busy} weeks={weeksIn(semester)}
            onToggle={(key) => setOpen((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]))}
            onEdit={edit} onRemove={remove} onKeep={keep} />
          {skippedLabels.length > 0 && (
            <Text testID="calendar-skipped-courses" style={styles.faint}>{`Skipped: ${skippedLabels.join(', ')}`}</Text>
          )}
          {included.length > 0 && <DraftBlocker drafts={included.map((row) => row.draft)} weeks={weeksIn(semester)} />}
          {(included.length > 0 || removed.length > 0) && (
            <Pressable
              testID="calendar-add"
              accessibilityRole="button"
              accessibilityState={{ disabled: busy || toCheck.length > 0 }}
              disabled={busy || toCheck.length > 0}
              onPress={add}
              style={[styles.button, (busy || toCheck.length > 0) && styles.off]}
            >
              <BusyLabel
                busy={saving}
                label={included.length > 0
                  ? (included.length === 1 ? 'Add 1 assignment' : `Add all ${included.length} assignments`)
                  : `Skip ${plural(removed.length, 'event', 'events')}`}
                busyLabel={included.length > 0 ? 'Adding…' : 'Saving…'}
                style={styles.buttonText}
              />
            </Pressable>
          )}
          {toCheck.length > 0 && (
            <Text testID="calendar-to-check" accessibilityLiveRegion="polite" style={styles.under}>
              {`${plural(toCheck.length, 'assignment', 'assignments')} to check${checkCourses.length === 1 ? ` in ${checkCourses[0]}` : ''} first`}
            </Text>
          )}
          {included.length > 0 && (
            <Pressable testID="calendar-review-mode" accessibilityRole="button" onPress={() => setCards(!cards)} style={styles.link}>
              <Text style={[styles.linkText, styles.centered]}>{cards ? 'Back to the short list' : 'Review one by one'}</Text>
            </Pressable>
          )}
        </>
      )}

      {notShown.length > 0 && (
        <Text testID="calendar-skipped" style={styles.faint}>
          {`Not shown: ${notShown.join(', and ')}.`}
        </Text>
      )}

      {hidden.length > 0 && (
        <Pressable
          testID="calendar-show-skipped"
          accessibilityRole="button"
          onPress={() => {
            const placed = placeByCourse([...rows, ...hidden.map(toRow)]);
            const known = new Set(rows.map(calendarCourseKey));
            setRows(placed);
            setSkippedKeys((keys) => [...keys, ...unnamedUnplaced(placed).filter((key) => !known.has(key))]);
            setShowedSkipped(true);
            setStep(1);
          }}
          style={styles.link}
        >
          <Text style={styles.linkText}>{`Show ${plural(hidden.length, 'skipped event', 'skipped events')}`}</Text>
        </Pressable>
      )}

      {enrichments.length > 0 && (
        <View testID="calendar-descriptions">
          <Text style={styles.faint}>
            {`Your Moodle calendar describes ${plural(enrichments.length, 'assignment', 'assignments')} you already have. Add the descriptions without adding duplicates.`}
          </Text>
          {enrichments.map((e, i) => (
            <View key={e.eventId} testID={`calendar-enrich-${i}`} style={styles.row}>
              <Text style={styles.label}>{taskTitle(e.taskId)}</Text>
              <Text style={styles.description}>{e.description}</Text>
              <Pressable
                testID={`calendar-enrich-add-${i}`}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => acceptDescriptions([e])}
                style={[styles.button, busy && styles.off]}
              >
                <Text style={styles.buttonText}>Add description</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {status !== null && (
        <Text testID="calendar-status" accessibilityLiveRegion="polite" style={styles.text}>
          {status}
        </Text>
      )}
    </ScrollView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  page: { padding: theme.space.md, gap: theme.space.md },
  center: { alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingTop: theme.space.xl },
  text: { color: theme.ink, fontSize: 14 },
  faint: { color: theme.muted, fontSize: 13 },
  under: { color: theme.muted, fontSize: 13, textAlign: 'center' },
  row: {
    gap: theme.space.xs,
    padding: theme.space.sm,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    backgroundColor: theme.surface,
    marginBottom: theme.space.sm,
  },
  label: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  description: { color: theme.ink, fontSize: 14, lineHeight: 20 },
  button: { backgroundColor: theme.accent, borderRadius: 12, minHeight: 52, justifyContent: 'center', alignItems: 'center' },
  off: { opacity: 0.45 },
  link: { ...theme.touchTarget },
  linkText: { color: theme.accent, fontSize: 14, fontWeight: '700' },
  centered: { textAlign: 'center' },
  buttonText: { color: theme.onAccent, fontSize: 16, fontWeight: '700' },
});
