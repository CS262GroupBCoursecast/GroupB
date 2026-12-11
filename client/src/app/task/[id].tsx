import { useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BusyLabel } from '../../components/Busy';
import { CategoryTile } from '../../components/CategoryTile';
import { HoursReview } from '../../components/HoursReview';
import { CATEGORY_INFO, categoryOf } from '../../lib/categories';
import { MAX_ESTIMATE_HOURS } from '../../lib/estimate';
import { checkDescriptionEdit, checkTaskEdit, editTextFor, TaskEditText } from '../../lib/task-edit';
import { courseLabel } from '../../lib/course-label';
import { afterSemester, Task, weeksIn } from '../../lib/types';
import { capacityByWeek } from '../../lib/capacity';
import { earlierStart } from '../../lib/tasks';
import { hoursLabel, wholeHours } from '../../lib/workload';
import { useSemester } from '../../state/semester-store';
import { Theme, useStyles, useTheme } from '../../theme';

/** One labelled line of the details, such as "Due · Week 6". */
function Detail({ label, value, testID }: { label: string; value: string; testID: string }) {
  const styles = useStyles(makeStyles);
  return (
    <View testID={testID} accessible accessibilityLabel={`${label}: ${value}`} style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

/** The due week, and whether it has passed with the work not done. */
function dueText(task: Task, currentWeek: number, weeks: number): string {
  // #320: a shortened semester keeps the work due after its end, and says so.
  if (afterSemester(task, { semesterWeeks: weeks })) return `Week ${task.dueWeek} · after the semester`;
  const overdue = !task.done && task.dueWeek < currentWeek;
  return `Week ${task.dueWeek}${overdue ? ' · overdue' : ''}`;
}

/** The weeks a long task is worked on, ending at its due week, or null for one week. */
function spreadText(task: Task): string | null {
  const weeks = task.spreadWeeks ?? 1;
  if (weeks <= 1) return null;
  return `Weeks ${task.dueWeek - weeks + 1}–${task.dueWeek}`;
}

/** The hours as they read on the details, or a plain "not set" when there are none. */
function hoursText(hours: number | null): string {
  return hours === null ? 'Not set yet' : hoursLabel(hours).replace(' hrs', ' hours').replace(' hr', ' hour');
}

/**
 * A description shown on the details: from Moodle (#248), or typed by the
 * student (#310). Some Moodle ones are pages long, so the card shows the first
 * part and says there is more; editing shows all of it. The app never
 * rewrites the text itself.
 */
const MAX_DESCRIPTION_CHARS = 600;
function descriptionText(description: string): string {
  const text = description.trim();
  if (text.length <= MAX_DESCRIPTION_CHARS) return text;
  const cut = text.slice(0, MAX_DESCRIPTION_CHARS);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 200 ? cut.slice(0, lastSpace) : cut).trimEnd()} …`;
}

/** One box of the edit card, with its label above it. */
function Field({
  label,
  testID,
  value,
  onChange,
  numeric,
  problem,
}: {
  label: string;
  testID: string;
  value: string;
  onChange: (text: string) => void;
  numeric?: 'number-pad' | 'decimal-pad';
  problem: boolean;
})
 {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        keyboardType={numeric ?? 'default'}
        style={[styles.input, problem && styles.inputProblem]}
      />
    </View>
  );
}

/**
 * US-44 (#159): an assignment's details, opened by tapping it on This week.
 *
 * It shows what the app knows about the task: its title, course, kind, due
 * week, the weeks a long task is spread over, and its hours. The due week
 * and hours can be corrected here, with one Save. The title is left out for
 * now. Only what changed is
 * sent, and it is saved on the server first, so the forecast only changes to
 * what was kept; if saving fails, nothing changes and the screen says so.
 */
export default function TaskDetailScreen() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { semester, saveTask, toggleDone } = useSemester();
  const task = semester.tasks.find((t) => t.id === id);

  const [text, setText] = useState<TaskEditText>(
    task === undefined ? { dueWeek: '', hours: '' } : editTextFor(task)
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingDone, setSavingDone] = useState(false);
  const [doneProblem, setDoneProblem] = useState<string | null>(null);
  const [showHoursReview, setShowHoursReview] = useState(false);
  // #310: the description card, read or being edited.
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [descriptionProblem, setDescriptionProblem] = useState<string | null>(null);
  const [savingDescription, setSavingDescription] = useState(false);
  const [descriptionSaved, setDescriptionSaved] = useState(false);

  if (task === undefined) {
    return (
      <View testID="task-missing" style={styles.page}>
        <Text style={styles.missing}>This assignment is no longer in your semester.</Text>
      </View>
    );
  }

  const course = semester.courses.find((c) => c.id === task.courseId);
  const category = categoryOf(task);
  const kind = category === undefined
  ? undefined
  : CATEGORY_INFO[category].label;
  const spread = spreadText(task);
  // Work after the semester has no start week to plan (#320).
  const start = afterSemester(task, semester) ? null : earlierStart(task, capacityByWeek(semester)(task.dueWeek));

  const type = (field: keyof TaskEditText) => (value: string) => {
    setText((current) => ({ ...current, [field]: value }));
    setSaved(false);
  };

  const save = async () => {
    Keyboard.dismiss(); // number pads have no return key (usability test 2)
    const checked = checkTaskEdit(task, text, weeksIn(semester));
    if (!checked.ok) {
      setSaved(false);
      setProblem(checked.problem);
      return;
    }
    setProblem(null);
    // Nothing differs from the task: nothing to save.
    if (Object.keys(checked.change).length === 0) {
      setSaved(true);
      return;
    }
    setSaving(true);
    setSaved(false);
    try {
      await saveTask(task.id, checked.change);
      setSaved(true);
    } catch (error) {
      setProblem(`Could not save, so nothing has changed. ${(error as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const editDescription = () => {
    setDescriptionDraft(task.description ?? '');
    setDescriptionProblem(null);
    setDescriptionSaved(false);
    setEditingDescription(true);
  };

  const cancelDescription = () => {
    setDescriptionProblem(null);
    setEditingDescription(false);
  };

  const saveDescription = async () => {
    Keyboard.dismiss(); // number pads have no return key (usability test 2)
    const checked = checkDescriptionEdit(task, descriptionDraft);
    if (!checked.ok) {
      setDescriptionProblem(checked.problem);
      return;
    }
    setDescriptionProblem(null);
    // The same as before: nothing to save.
    if (Object.keys(checked.change).length === 0) {
      setEditingDescription(false);
      return;
    }
    setSavingDescription(true);
    try {
      await saveTask(task.id, checked.change);
      setEditingDescription(false);
      setDescriptionSaved(true);
    } catch (error) {
      setDescriptionProblem(`Could not save, so nothing has changed. ${(error as Error).message}`);
    } finally {
      setSavingDescription(false);
    }
  };

  const changeDone = async () => {
    setSavingDone(true);
    setDoneProblem(null);
    try {
      await toggleDone(task.id);
      setShowHoursReview(!task.done);
    } catch (error) {
      setDoneProblem(`Could not save, so nothing has changed. ${(error as Error).message}`);
    } finally {
      setSavingDone(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <CategoryTile category={category} />
        <View style={styles.names}>
          <Text testID="task-title" accessibilityRole="header" style={styles.title}>
            {task.title}
          </Text>
          <Text style={styles.course}>
            {course === undefined ? '' : courseLabel(course)}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Detail testID="task-due" label="Due" value={dueText(task, semester.currentWeek, weeksIn(semester))} />
        {start !== null && <Detail testID="task-start" label="Start" value={start <= semester.currentWeek ? 'Now' : `Week ${start}`} />}
        {spread !== null && <Detail testID="task-spread" label="Worked on" value={spread} />}
        {kind !== undefined && (
  <Detail testID="task-kind" label="Kind" value={kind} />
)}
        <Detail testID="task-status" label="Status" value={task.done ? 'Done' : 'To do'} />
        <Detail testID="task-hours" label="Estimated hours" value={hoursText(task.estimatedHours)} />
      </View>

      <View testID="task-description" style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.label}>What it is about</Text>
          {!editingDescription && (
            <Pressable
              testID="task-description-edit"
              accessibilityRole="button"
              accessibilityLabel={task.description ? 'Edit the description' : 'Add a description'}
              onPress={editDescription}
              hitSlop={8}
            >
              <Text style={styles.link}>{task.description ? 'Edit' : 'Add'}</Text>
            </Pressable>
          )}
        </View>
        {editingDescription ? (
          <>
            <TextInput
              testID="task-description-input"
              accessibilityLabel="Description"
              value={descriptionDraft}
              onChangeText={(value) => setDescriptionDraft(value)}
              multiline
              textAlignVertical="top"
              placeholder="What the assignment asks for, or notes to yourself"
              placeholderTextColor={theme.muted}
              style={[styles.input, styles.descriptionInput, descriptionProblem !== null && styles.inputProblem]}
            />
            <Text style={styles.help}>Leave it empty to remove the description.</Text>
            <View style={styles.row}>
              <Pressable
                testID="task-description-save"
                accessibilityRole="button"
                accessibilityLabel="Save the description"
                accessibilityState={{ disabled: savingDescription }}
                disabled={savingDescription}
                onPress={saveDescription}
                style={[styles.save, savingDescription && styles.saveOff]}
              >
                <BusyLabel busy={savingDescription} label="Save" busyLabel="Saving…" style={styles.saveText} />
              </Pressable>
              <Pressable
                testID="task-description-cancel"
                accessibilityRole="button"
                accessibilityLabel="Cancel editing the description"
                accessibilityState={{ disabled: savingDescription }}
                disabled={savingDescription}
                onPress={cancelDescription}
                style={[styles.cancel, savingDescription && styles.saveOff]}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          </>
        ) : task.description ? (
          <Text style={styles.description}>{descriptionText(task.description)}</Text>
        ) : (
          <Text style={styles.help}>
            No description yet. Add your own, or import your Moodle calendar to bring one in.
          </Text>
        )}
        {descriptionProblem !== null && (
          <Text testID="task-description-problem" accessibilityLiveRegion="polite" style={styles.problem}>
            {descriptionProblem}
          </Text>
        )}
        {descriptionSaved && !editingDescription && (
          <Text testID="task-description-saved" accessibilityLiveRegion="polite" style={styles.saved}>
            Saved.
          </Text>
        )}
      </View>

      {start !== null && (
        <Text testID="task-start-explanation" style={styles.help}>
          {start <= semester.currentWeek ? 'Starting now' : `Starting in week ${start}`} spreads its {wholeHours(task.estimatedHours!)} hours so week {task.dueWeek} fits.
        </Text>
      )}

      <Pressable
        testID="task-toggle-done"
        accessibilityRole="button"
        accessibilityLabel={task.done ? 'Mark as not done' : 'Mark as done'}
        accessibilityState={{ disabled: savingDone || saving }}
        disabled={savingDone || saving}
        onPress={changeDone}
        style={[styles.completion, task.done && styles.completionOutline, (savingDone || saving) && styles.saveOff]}
      >
        {!savingDone && <Ionicons name="checkmark" size={20} color={task.done ? theme.accent : theme.surface} />}
        <BusyLabel
          busy={savingDone}
          label={task.done ? 'Mark as not done' : 'Mark as done'}
          busyLabel="Saving…"
          style={[styles.completionText, task.done && styles.completionOutlineText]}
        />
      </Pressable>
      {doneProblem !== null && <Text accessibilityLiveRegion="polite" style={styles.problem}>{doneProblem}</Text>}
      {showHoursReview && task.done && (
        <HoursReview task={task} closeOnSave onClose={() => setShowHoursReview(false)} />
      )}

      <View style={styles.card}>
        <Text style={styles.label}>Change the details</Text>
        <View style={styles.row}>
          <Field
            label="Due week"
            testID="task-week-input"
            value={text.dueWeek}
            onChange={type('dueWeek')}
            numeric="number-pad"
            problem={problem !== null}
          />
          <Field
            label="Estimated hours"
            testID="task-hours-input"
            value={text.hours}
            onChange={type('hours')}
            numeric="decimal-pad"
            problem={problem !== null}
          />
        </View>
        <Text testID="task-hours-help" style={styles.help}>
          Estimated hours: how long you expect it to take you, outside class. More than 0 and up to{' '}
          {MAX_ESTIMATE_HOURS}; leave it blank if you do not know yet. Due week: 1 to {weeksIn(semester)}.
        </Text>
        <Pressable
          testID="task-save"
          accessibilityRole="button"
          accessibilityLabel={`Save changes to ${task.title}`}
          accessibilityState={{ disabled: saving || savingDone }}
          disabled={saving || savingDone}
          onPress={save}
          style={[styles.save, saving && styles.saveOff]}
        >
          <BusyLabel busy={saving} label="Save" busyLabel="Saving…" style={styles.saveText} />
        </Pressable>
        {problem !== null && (
          <Text testID="task-problem" accessibilityLiveRegion="polite" style={styles.problem}>
            {problem}
          </Text>
        )}
        {saved && (
          <Text testID="task-saved" accessibilityLiveRegion="polite" style={styles.saved}>
            Saved. Your forecast uses these details now.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  page: { padding: theme.space.md, gap: theme.space.md },
  completion: {
    minHeight: 44, borderRadius: 22, borderWidth: 1.5, borderColor: theme.accent,
    backgroundColor: theme.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: theme.space.sm, padding: theme.space.sm,
  },
  completionOutline: { backgroundColor: theme.surface },
  completionText: { color: theme.surface, fontSize: 15, fontWeight: '700' },
  completionOutlineText: { color: theme.accent },
  missing: { fontSize: 15, color: theme.muted },
  top: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  names: { flex: 1, gap: 2 },
  title: { fontSize: 22, fontWeight: '800', color: theme.ink },
  course: { fontSize: 13, color: theme.muted },
  card: {
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.rule,
    padding: theme.space.md,
    gap: theme.space.sm,
  },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.space.sm },
  detailLabel: { fontSize: 14, color: theme.muted },
  detailValue: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: theme.ink, textAlign: 'right' },
  description: { fontSize: 14, lineHeight: 20, color: theme.ink },
  label: { fontSize: 14, fontWeight: '700', color: theme.ink },
  row: { flexDirection: 'row', gap: theme.space.sm },
  field: { gap: 4, width: 110 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: theme.muted },
  input: {
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs + 2,
    fontSize: 15,
    color: theme.ink,
    backgroundColor: theme.bg,
  },
  inputProblem: { borderColor: theme.heavy },
  save: {
    alignSelf: 'flex-start',
    backgroundColor: theme.accent,
    borderRadius: 999,
    paddingHorizontal: theme.space.lg,
    paddingVertical: theme.space.xs + 4,
  },
  saveOff: { opacity: 0.6 },
  cancel: {
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderColor: theme.accent,
    borderRadius: 999,
    paddingHorizontal: theme.space.lg,
    paddingVertical: theme.space.xs + 2.5,
  },
  cancelText: { fontSize: 14, fontWeight: '700', color: theme.accent },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 14, fontWeight: '700', color: theme.accent },
  descriptionInput: { minHeight: 120, lineHeight: 20 },
  saveText: { fontSize: 14, fontWeight: '700', color: theme.surface },
  help: { fontSize: 12, color: theme.muted },
  problem: { fontSize: 13, fontWeight: '600', color: theme.heavy },
  saved: { fontSize: 13, fontWeight: '600', color: theme.accent },
});
