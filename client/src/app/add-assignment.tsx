import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EmptyAction, EmptyState } from '../components/EmptyState';
import { addTasks } from '../lib/api';
import { MAX_ESTIMATE_HOURS } from '../lib/estimate';
import { checkDraft } from '../lib/review';
import { weeksIn } from '../lib/types';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles, useTheme } from '../theme';

/**
 * Add one assignment by hand (usability test 2). Before this, the only way
 * was a "Week N:" line in the syllabus paste box, which testers called "very
 * janky" and did not expect. The form checks the boxes with the same rules
 * as the syllabus review (checkDraft), saves on the server (POST /tasks), and
 * then adds the assignment to the semester. It stays open with the course
 * and week kept, so several can be added in a row.
 */
export default function AddAssignmentScreen() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { courseId: openedFrom } = useLocalSearchParams<{ courseId?: string }>();
  const { semester, addTasks: addToSemester } = useSemester();
  const weeks = weeksIn(semester);

  const firstCourse = semester.courses.find((c) => c.id === openedFrom) ?? semester.courses[0];
  const [courseId, setCourseId] = useState(firstCourse?.id ?? '');
  const [title, setTitle] = useState('');
  const [week, setWeek] = useState(String(semester.currentWeek));
  const [hours, setHours] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (semester.courses.length === 0) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <EmptyState title="Add a course first" message="An assignment belongs to a course. Add one to start building your semester.">
          <EmptyAction label="Add a course" onPress={() => router.push('/add-course')} />
        </EmptyState>
      </ScrollView>
    );
  }

  const course = semester.courses.find((c) => c.id === courseId) ?? firstCourse!;

  // Typing again clears the last result, so an old "Added" never sits beside new text.
  const typing = (set: (text: string) => void) => (text: string) => {
    set(text);
    setStatus(null);
  };

  const add = async () => {
    Keyboard.dismiss();
    const checked = checkDraft({ title, week, hours }, weeks);
    if (!checked.ok) {
      setStatus(null);
      setProblem(checked.error);
      return;
    }
    setProblem(null);
    setSaving(true);
    try {
      const saved = await addTasks([{ courseId: course.id, ...checked.value }]);
      addToSemester(saved);
      setStatus(`Added ${checked.value.title} to ${course.code}, due week ${checked.value.dueWeek}.`);
      setTitle('');
      setHours('');
    } catch (error) {
      setProblem(`Could not save, so nothing was added. ${(error as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.guidance}>
        Add one assignment. To add a whole course&apos;s work at once, use Add a Syllabus.
      </Text>

      <Text style={styles.label}>Course</Text>
      <View style={styles.row}>
        {semester.courses.map((c) => (
          <Pressable
            key={c.id}
            testID={`add-assignment-course-${c.id}`}
            accessibilityRole="button"
            accessibilityLabel={c.code}
            accessibilityState={{ selected: c.id === course.id }}
            onPress={() => {
              setCourseId(c.id);
              setStatus(null);
            }}
            style={[styles.chip, c.id === course.id && styles.chipOn]}
          >
            <Text style={[styles.chipText, c.id === course.id && styles.chipTextOn]}>{c.code}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>What is it?</Text>
      <TextInput
        testID="add-assignment-title"
        accessibilityLabel="Assignment title"
        value={title}
        onChangeText={typing(setTitle)}
        placeholder="e.g. Homework 3"
        placeholderTextColor={theme.faint}
        returnKeyType="done"
        style={[styles.input, problem !== null && styles.inputProblem]}
      />

      <View style={styles.pair}>
        <View style={styles.field}>
          <Text style={styles.label}>Due week</Text>
          <TextInput
            testID="add-assignment-week"
            accessibilityLabel="Due week"
            value={week}
            onChangeText={typing(setWeek)}
            keyboardType="number-pad"
            returnKeyType="done"
            style={[styles.input, problem !== null && styles.inputProblem]}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Hours (optional)</Text>
          <TextInput
            testID="add-assignment-hours"
            accessibilityLabel="Estimated hours"
            value={hours}
            onChangeText={typing(setHours)}
            keyboardType="decimal-pad"
            returnKeyType="done"
            placeholder="e.g. 3"
            placeholderTextColor={theme.faint}
            style={[styles.input, problem !== null && styles.inputProblem]}
          />
        </View>
      </View>
      <Text style={styles.help}>
        This is week {semester.currentWeek} of {weeks}. Hours: how long you expect it to take outside class, more than
        0 and up to {MAX_ESTIMATE_HOURS}. Leave them blank if you don&apos;t know yet.
      </Text>

      <Pressable
        testID="add-assignment-save"
        accessibilityRole="button"
        accessibilityLabel="Add assignment"
        accessibilityState={{ disabled: saving }}
        disabled={saving}
        onPress={add}
        style={[styles.button, saving && styles.buttonOff]}
      >
        <Text style={styles.buttonText}>{saving ? 'Adding…' : 'Add assignment'}</Text>
      </Pressable>

      {problem !== null && (
        <Text testID="add-assignment-problem" accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      )}
      {status !== null && (
        <Text testID="add-assignment-status" accessibilityLiveRegion="polite" style={styles.status}>
          {status}
        </Text>
      )}
    </ScrollView>
  );
}

const makeStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { padding: theme.space.md, gap: theme.space.sm },
    guidance: { color: theme.muted, fontSize: 14, lineHeight: 20 },
    label: { color: theme.ink, fontSize: 14, fontWeight: '600', marginTop: theme.space.xs },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.xs },
    chip: {
      ...theme.touchTarget,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.rule,
      borderRadius: theme.radius,
      paddingHorizontal: theme.space.sm,
    },
    chipOn: { borderColor: theme.accent, backgroundColor: theme.accentSoft },
    chipText: { color: theme.ink },
    chipTextOn: { color: theme.accent, fontWeight: '700' },
    input: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.rule,
      borderRadius: theme.radius,
      color: theme.ink,
      fontSize: 15,
      paddingHorizontal: theme.space.sm,
      paddingVertical: theme.space.xs + 4,
    },
    inputProblem: { borderColor: theme.heavy },
    pair: { flexDirection: 'row', gap: theme.space.sm },
    field: { flex: 1, gap: theme.space.xs },
    help: { color: theme.faint, fontSize: 12, lineHeight: 17 },
    button: { backgroundColor: theme.accent, borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: theme.space.sm },
    buttonOff: { opacity: 0.6 },
    buttonText: { color: theme.onAccent, fontSize: 15, fontWeight: '700' },
    problem: { color: theme.heavy, fontSize: 13, fontWeight: '600' },
    status: { color: theme.accent, fontSize: 14, fontWeight: '600' },
  });
