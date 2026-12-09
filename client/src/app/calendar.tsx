import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BusyLabel, BusyPanel } from '../components/Busy';
import { CalendarCourseGroup } from '../components/CalendarCourseGroup';
import { calendarCourseKey, groupCalendarRows } from '../lib/calendar-courses';
import { CalendarChanges } from '../components/CalendarChanges';
import { DraftBlocker, DraftCard, DraftNotice } from '../components/DraftCard';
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
  /** Moodle's own name for the event's course, shown so events from different classes can be told apart. */
  moodleCourse: string | null;
  alreadyInSemester: boolean;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const toRow = (p: CalendarProposal): Row => ({
  eventId: p.eventId,
  draft: { title: p.title, week: String(p.dueWeek), hours: '' },
  courseId: p.courseId,
  moodleCourse: p.moodleCourse?.trim() || null,
  alreadyInSemester: p.alreadyInSemester,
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
  return rows.map((row) => ({ ...row, courseId: matches.get(calendarCourseKey(row)) ?? null }));
};

/**
 * US-49 (#165): review the events from a saved Moodle calendar before they
 * become tasks, the same way a syllabus is reviewed (US-30).
 *
 * Each event arrives with its title, its semester week and, when it could
 * be matched, its course. Events that name no course of the student's wait
 * for them to place it. Events carry no hours, so tasks arrive without an
 * estimate unless the student types one (US-13). Nothing is saved until Add.
 *
 * US-50 (#166): above them, deadlines that changed in Moodle since they were
 * added (moved or removed), each waiting for Accept or Keep mine.
 *
 * #254: an event the student removes is sent as skipped when they press Add
 * (or Skip, when they removed every event), so it is not offered again.
 * Events skipped before can be shown again and added.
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
  const [errors, setErrors] = useState<(string | null)[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingCourse, setSavingCourse] = useState(false);
  const [skippedCourses, setSkippedCourses] = useState<{ key: string; label: string; rows: Row[] }[]>([]);
  const styles = useStyles(makeStyles);

  useEffect(() => {
    let cancelled = false;
    // Both read the same calendar; a link that stopped working fails both, with one message.
    Promise.all([fetchCalendarEvents(), fetchCalendarChanges()])
      .then(([result, changed]) => {
        if (cancelled) return;
        setLoaded(result);
        setChanges(changed?.changes ?? []);
        setEnrichments(result.enrichments ?? []);
        setRows(placeByCourse(result.proposals.map(toRow)));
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

  // Accept the shown descriptions (#248): copy each event's description onto
  // its existing task, then update those tasks locally so the detail shows it.
  const acceptDescriptions = async (kept: CalendarEnrichment[]) => {
    if (kept.length === 0 || saving || savingCourse) return;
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

  const edit = (index: number, field: keyof Draft, value: string) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, draft: { ...row.draft, [field]: value } } : row)));
  const place = (key: string, courseId: string) => {
    setRows((current) => current.map((row) => calendarCourseKey(row) === key ? {
      ...row, courseId,
      alreadyInSemester: semester.tasks.some((task) => task.courseId === courseId &&
        task.dueWeek === Number(row.draft.week) && task.title.trim().toLowerCase() === row.draft.title.trim().toLowerCase()),
    } : row));
    setErrors([]);
    setStatus(null);
  };
  const skipCourse = (key: string, label: string) => {
    setSkippedCourses((current) => [...current, { key, label, rows: rows.filter((row) => calendarCourseKey(row) === key) }]);
    setRows((current) => current.filter((row) => calendarCourseKey(row) !== key));
    setErrors([]);
    setStatus(null);
  };
  const undoSkip = (key: string) => {
    const skipped = skippedCourses.find((group) => group.key === key);
    if (skipped) {
      const order = new Map([...(loaded?.proposals ?? []), ...(loaded?.skipped ?? [])].map((row, index) => [row.eventId, index]));
      setRows((current) => [...current, ...skipped.rows].sort((a, b) => (order.get(a.eventId) ?? 0) - (order.get(b.eventId) ?? 0)));
    }
    setSkippedCourses((current) => current.filter((group) => group.key !== key));
    setErrors([]);
    setStatus(null);
  };
  const remove = (index: number) => {
    const eventId = rows[index]?.eventId;
    if (eventId !== undefined) setRemoved((current) => (current.includes(eventId) ? current : [...current, eventId]));
    setRows((current) => current.filter((_, i) => i !== index));
    setErrors((current) => current.filter((_, i) => i !== index));
  };

  const add = async () => {
    if ((rows.length === 0 && removed.length === 0) || saving || savingCourse) return;

    // Check every row first, so the student sees every problem at once.
    const problems: (string | null)[] = [];
    const ready: NewCalendarTask[] = [];
    for (const row of rows) {
      const checked = checkDraft(row.draft, weeksIn(semester));
      if (!checked.ok) problems.push(checked.error);
      else if (row.courseId === null) problems.push('Choose the course this belongs to.');
      else {
        problems.push(null);
        ready.push({ eventId: row.eventId, courseId: row.courseId, ...checked.value });
      }
    }
    setErrors(problems);
    if (ready.length < rows.length) {
      setStatus('Fix the highlighted assignments first.');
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
      setErrors([]);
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
  const skipped: string[] = [];
  if (loaded.alreadyAdded > 0) skipped.push(`${plural(loaded.alreadyAdded, 'event was', 'events were')} added before`);
  if (loaded.outsideSemester > 0) skipped.push(`${plural(loaded.outsideSemester, 'event falls', 'events fall')} outside weeks 1 to ${weeksIn(semester)}`);

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <CalendarChanges
        changes={changes}
        onSettled={({ tasks, removedTaskIds }) => {
          replaceTasks(tasks);
          removeTasks(removedTaskIds);
        }}
      />

      {rows.length > 0 ? (
        <>
          <View testID="calendar-review-banner" style={styles.banner}>
            <Text style={styles.bannerText}>From your Moodle calendar. Check them before they reach your forecast.</Text>
          </View>
          <Text style={styles.faint}>
            {`Found ${plural(rows.length, 'new assignment', 'new assignments')}. Calendar events have no hours, so add them now or later.`}
          </Text>
        </>
      ) : (
        status === null &&
        removed.length === 0 &&
        changes.length === 0 &&
        enrichments.length === 0 &&
        skippedCourses.length === 0 && (
          <Text testID="calendar-nothing-new" style={styles.text}>
            Nothing new in your Moodle calendar.
          </Text>
        )
      )}
      {skipped.length > 0 && (
        <Text testID="calendar-skipped" style={styles.faint}>
          {`Not shown: ${skipped.join(', and ')}.`}
        </Text>
      )}

      {hidden.length > 0 && (
        <Pressable
          testID="calendar-show-skipped"
          accessibilityRole="button"
          onPress={() => {
            setRows((current) => placeByCourse([...current, ...hidden.map(toRow)]));
            setShowedSkipped(true);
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
                accessibilityState={{ disabled: saving || savingCourse }}
                disabled={saving || savingCourse}
                onPress={() => acceptDescriptions([e])}
                style={[styles.button, (saving || savingCourse) && styles.off]}
              >
                <Text style={styles.buttonText}>Add description</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {skippedCourses.map((group) => (
        <View key={group.key}>
          <Text accessibilityLiveRegion="polite" style={styles.faint}>Skipped {group.label} for this import.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`Undo skip ${group.label}`}
            disabled={saving || savingCourse} style={styles.link} onPress={() => undoSkip(group.key)}>
            <Text style={styles.linkText}>Undo skip</Text>
          </Pressable>
        </View>
      ))}
      {groupCalendarRows(rows).map((group) => (
        <CalendarCourseGroup key={group.key} source={group.label} eventTitle={group.rows[0].draft.title}
          count={group.rows.length} courses={semester.courses} courseId={group.rows[0].courseId}
          disabled={saving || savingCourse} onBusyChange={setSavingCourse}
          onPlace={(id) => place(group.key, id)}
          onAdded={(course) => { addCourse(course); place(group.key, course.id); }}
          onSkip={() => skipCourse(group.key, group.label ?? group.rows[0].draft.title)}>
          {group.rows.map((row) => {
            const i = rows.indexOf(row);
            return (
              <View key={row.eventId} testID={`calendar-event-${i}`} style={styles.row}>
                <Text style={styles.moodle}>{row.moodleCourse ? `From Moodle: ${row.moodleCourse}` : 'No course in Moodle'}</Text>
                  <DraftCard
                    weeks={weeksIn(semester)}
                    disabled={saving || savingCourse}
                    draft={row.draft}
                    index={i}
                    error={errors[i]}
                    // A notice also marks the card as needing review, so an unplaced
                    // event never shows the "ready to add" tick.
                    duplicateHint={
                      row.courseId === null
                        ? 'Choose the course this belongs to, above.'
                        : row.alreadyInSemester
                          ? `Already in your semester for ${code(row.courseId)}, week ${row.draft.week}. Remove it unless it is a different assignment.`
                          : undefined
                    }
                    onChange={(field, value) => edit(i, field, value)}
                    onRemove={() => remove(i)}
                  />
              </View>
            );
          })}
        </CalendarCourseGroup>
      ))}

      {(rows.length > 0 || removed.length > 0) && (
        <>
          {rows.length > 0 && <DraftBlocker drafts={rows.map((row) => row.draft)} weeks={weeksIn(semester)} />}
          <Pressable
            testID="calendar-add"
            accessibilityRole="button"
            accessibilityState={{ disabled: saving || savingCourse }}
            disabled={saving || savingCourse}
            onPress={add}
            style={[styles.button, (saving || savingCourse) && styles.off]}
          >
            <BusyLabel
              busy={saving}
              label={rows.length > 0 ? 'Add to semester' : `Skip ${plural(removed.length, 'event', 'events')}`}
              busyLabel={rows.length > 0 ? 'Adding…' : 'Saving…'}
              style={styles.buttonText}
            />
          </Pressable>
        </>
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
  page: { padding: theme.space.md, gap: theme.space.sm },
  center: { alignItems: 'center', justifyContent: 'center', gap: theme.space.sm, paddingTop: theme.space.xl },
  banner: { backgroundColor: theme.accentSoft, borderRadius: theme.radius, padding: theme.space.sm },
  bannerText: { color: theme.accent, fontWeight: '700' },
  text: { color: theme.ink, fontSize: 14 },
  faint: { color: theme.muted, fontSize: 13 },
  row: {
    gap: theme.space.xs,
    padding: theme.space.sm,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    backgroundColor: theme.surface,
    marginBottom: theme.space.sm,
  },
  moodle: { color: theme.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  label: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  description: { color: theme.ink, fontSize: 14, lineHeight: 20 },
  button: { backgroundColor: theme.accent, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  off: { opacity: 0.6 },
  link: { ...theme.touchTarget },
  linkText: { color: theme.accent, fontSize: 14, fontWeight: '600' },
  buttonText: { color: theme.surface, fontSize: 15, fontWeight: '700' },
});
