import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { Theme, useStyles, useTheme } from '../theme';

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
  moodleCourse: p.moodleCourse ?? null,
  alreadyInSemester: p.alreadyInSemester,
});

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
  const { semester, addTasks, replaceTasks, removeTasks } = useSemester();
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
  const styles = useStyles(makeStyles);
  const theme = useTheme();

  useEffect(() => {
    let cancelled = false;
    // Both read the same calendar; a link that stopped working fails both, with one message.
    Promise.all([fetchCalendarEvents(), fetchCalendarChanges()])
      .then(([result, changed]) => {
        if (cancelled) return;
        setLoaded(result);
        setChanges(changed?.changes ?? []);
        setEnrichments(result.enrichments ?? []);
        setRows(result.proposals.map(toRow));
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
    if (kept.length === 0 || saving) return;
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
  const place = (index: number, courseId: string) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, courseId } : row)));
  const remove = (index: number) => {
    const eventId = rows[index]?.eventId;
    if (eventId !== undefined) setRemoved((current) => (current.includes(eventId) ? current : [...current, eventId]));
    setRows((current) => current.filter((_, i) => i !== index));
    setErrors((current) => current.filter((_, i) => i !== index));
  };

  const add = async () => {
    if ((rows.length === 0 && removed.length === 0) || saving) return;

    // Check every row first, so the student sees every problem at once.
    const problems: (string | null)[] = [];
    const ready: NewCalendarTask[] = [];
    for (const row of rows) {
      const checked = checkDraft(row.draft);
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
        <ActivityIndicator color={theme.accent} />
        <Text style={styles.faint}>Reading your Moodle calendar…</Text>
      </View>
    );
  }

  const hidden = showedSkipped ? [] : (loaded.skipped ?? []);
  const skipped: string[] = [];
  if (loaded.alreadyAdded > 0) skipped.push(`${plural(loaded.alreadyAdded, 'event was', 'events were')} added before`);
  if (loaded.outsideSemester > 0) skipped.push(`${plural(loaded.outsideSemester, 'event falls', 'events fall')} outside weeks 1 to 15`);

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
        enrichments.length === 0 && (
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
            setRows((current) => [...current, ...hidden.map(toRow)]);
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
                accessibilityState={{ disabled: saving }}
                disabled={saving}
                onPress={() => acceptDescriptions([e])}
                style={[styles.button, saving && styles.off]}
              >
                <Text style={styles.buttonText}>Add description</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {rows.map((row, i) => (
        // One card per event, so the course choice clearly belongs to the
        // assignment inside the same card (TJ's bug list).
        <View key={row.eventId} testID={`calendar-event-${i}`} style={styles.row}>
          <Text style={styles.moodle}>
            {row.moodleCourse !== null ? `From Moodle: ${row.moodleCourse}` : 'No course in Moodle'}
          </Text>
          <View style={styles.courses}>
            <Text style={styles.label}>{row.courseId === null ? 'Which course?' : 'Course'}</Text>
            {semester.courses.map((course) => (
              <Pressable
                key={course.id}
                accessibilityRole="button"
                accessibilityLabel={`Put ${row.draft.title || `assignment ${i + 1}`} in ${course.code}`}
                accessibilityState={{ selected: row.courseId === course.id }}
                onPress={() => place(i, course.id)}
                style={[styles.chip, row.courseId === course.id && styles.chipOn]}
              >
                <Text style={[styles.chipText, row.courseId === course.id && styles.chipTextOn]}>{course.code}</Text>
              </Pressable>
            ))}
          </View>
          <DraftCard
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
      ))}

      {(rows.length > 0 || removed.length > 0) && (
        <>
          {rows.length > 0 && <DraftBlocker drafts={rows.map((row) => row.draft)} />}
          <Pressable
            testID="calendar-add"
            accessibilityRole="button"
            accessibilityState={{ disabled: saving }}
            disabled={saving}
            onPress={add}
            style={[styles.button, saving && styles.off]}
          >
            <Text style={styles.buttonText}>
              {saving
                ? rows.length > 0
                  ? 'Adding…'
                  : 'Saving…'
                : rows.length > 0
                  ? 'Add to semester'
                  : `Skip ${plural(removed.length, 'event', 'events')}`}
            </Text>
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
  courses: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.xs },
  label: { color: theme.muted, fontSize: 13, fontWeight: '600' },
  description: { color: theme.ink, fontSize: 14, lineHeight: 20 },
  chip: { ...theme.touchTarget, alignItems: 'center', borderWidth: 1, borderColor: theme.rule, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipOn: { borderColor: theme.accent, backgroundColor: theme.accentSoft },
  chipText: { color: theme.muted, fontSize: 12, fontWeight: '600' },
  chipTextOn: { color: theme.accent },
  button: { backgroundColor: theme.accent, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  off: { opacity: 0.6 },
  link: { ...theme.touchTarget },
  linkText: { color: theme.accent, fontSize: 14, fontWeight: '600' },
  buttonText: { color: theme.surface, fontSize: 15, fontWeight: '700' },
});
