import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { SemesterStartPicker } from './SemesterStartPicker';
import { Theme, useStyles, useTheme } from '../theme';
import { BusyLabel } from './Busy';

type Props = {
  /** The student's allocated time now (hours a week), put in the box to start with. */
  capacity: number;
  /** How many courses the student has. Step 4 asks for a first course only when it is 0. */
  courseCount: number;
  /** The day the semester began, as YYYY-MM-DD, or null when none is set (#259). */
  startDate: string | null;
  /** Keeps the start date (#259). Rejects when it could not be kept. */
  onSaveStartDate: (date: string) => Promise<void>;
  /** True for the welcome right after sign-up: the student must choose a date. */
  requireStartDate?: boolean;
  /** Keeps the new hours (US-32). Rejects when they could not be kept. */
  onSaveHours: (hours: number) => Promise<void>;
  /** Opens Add a course, the first step to adding a syllabus. */
  onAddCourse: () => void;
  onLinkCalendar?: () => void;
  onAddSyllabus?: () => void;
  /** Leaves the welcome, from Skip or Later. */
  onClose: () => void;
  /** Only supplied for the welcome opened immediately after sign-up. */
  accountEmail?: string | null;
  onStartOver?: () => void;
  /** Where the hours card is, so the screen can keep it above the keyboard (#260). */
  onHoursLayout?: (e: LayoutChangeEvent) => void;
};

const STEPS = 4;

/**
 * US-47 (#162): the short welcome a new account sees once, right after
 * signing up, and that Help on Forecast opens again.
 *
 * Four steps: what the app does, the day the semester began (#259), the hours
 * the student sets aside each week, and adding a course (their first, if they
 * have none) and its syllabus. Skip leaves at any step except the start date
 * right after sign-up, where the week cannot be worked out without it. The
 * words are the ones agreed in US-43 (docs/UI_DESIGN.md, "Words we use"):
 * allocated time, heavy week.
 */
export function Welcome({ capacity, courseCount, startDate, onSaveStartDate, requireStartDate, onSaveHours, onAddCourse, onLinkCalendar, onAddSyllabus, onClose, accountEmail, onStartOver, onHoursLayout }: Props) {
  const [step, setStep] = useState(1);
  const [text, setText] = useState(String(capacity));
  const [chosen, setChosen] = useState<string | null>(startDate);
  const [startProblem, setStartProblem] = useState<string | null>(null);
  const [savingStart, setSavingStart] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const styles = useStyles(makeStyles);
  const theme = useTheme();

  const saveStartDate = async () => {
    if (chosen === null) {
      if (requireStartDate) {
        setStartProblem('Choose the day your semester starts.');
        return;
      }
      setStep(3);
      return;
    }
    // The same date again: nothing to keep, just move on.
    if (chosen !== startDate) {
      setSavingStart(true);
      try {
        await onSaveStartDate(chosen);
      } catch {
        setStartProblem('Could not save. Your semester start date is unchanged.');
        return;
      } finally {
        setSavingStart(false);
      }
    }
    setStep(3);
  };

  const saveHours = async () => {
    const hours = parseWeeklyHours(text);
    if (hours === null) {
      setProblem(`Enter whole hours from ${MIN_WEEKLY_HOURS} to ${MAX_WEEKLY_HOURS}.`);
      return;
    }
    // The same hours again: nothing to keep, just move on.
    if (hours !== capacity) {
      setSaving(true);
      try {
        await onSaveHours(hours);
      } catch {
        setProblem(`Could not save. Your hours are still ${capacity}.`);
        return;
      } finally {
        setSaving(false);
      }
    }
    setStep(4);
  };

  return (
    <View testID="welcome" style={styles.page}>
      <View style={styles.top}>
        <Text testID="welcome-step" style={styles.step}>
          Step {step} of {STEPS}
        </Text>
        {step < STEPS && !(requireStartDate && step === 2) && (
          <Pressable testID="welcome-skip" accessibilityRole="button" style={theme.touchTarget} onPress={onClose}>
            <Text style={styles.link}>Skip</Text>
          </Pressable>
        )}
      </View>

      {step === 1 && (
        <View style={styles.card}>
          {accountEmail && (
            <View>
              <Text style={styles.help}>Your account: {accountEmail}</Text>
              <Pressable accessibilityRole="button" style={styles.startOver} onPress={onStartOver}>
                <Text style={styles.link}>Wrong email? Start over</Text>
              </Pressable>
            </View>
          )}
          <Text accessibilityRole="header" style={styles.title}>
            Plan your weeks before they get heavy
          </Text>
          <Text style={styles.body}>
            Crunch Week adds up the hours your assignments need, week by week, for the whole semester.
          </Text>
          <Text style={styles.body}>
            Forecast shows your upcoming workload, which weeks need more time than you set aside outside class, and when to start your assignments.
          </Text>
          <Pressable testID="welcome-next" accessibilityRole="button" onPress={() => setStep(2)} style={styles.button}>
            <Text style={styles.buttonText}>Next</Text>
          </Pressable>
        </View>
      )}

      {step === 2 && (
        <View testID="welcome-start-card" style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>
            Set your semester start date
          </Text>
          <Text testID="welcome-start-note" style={styles.body}>
            Already in the semester? Choose the first day of classes. Week 1 begins on the Monday of that week. The app counts the weeks from there.
          </Text>
          <SemesterStartPicker
            value={chosen}
            onChange={(date) => {
              setChosen(date);
              setStartProblem(null);
            }}
          />
          {startProblem !== null ? (
            <Text testID="welcome-start-problem" style={styles.problem} accessibilityLiveRegion="polite">
              {startProblem}
            </Text>
          ) : (
            <Text style={styles.help}>You can change it later.</Text>
          )}
          <Pressable
            testID="welcome-save-start"
            accessibilityRole="button"
            accessibilityState={{ busy: savingStart }}
            disabled={savingStart}
            onPress={saveStartDate}
            style={styles.button}
          >
            <BusyLabel busy={savingStart} label="Save and continue" busyLabel="Saving…" style={styles.buttonText} />
          </Pressable>
        </View>
      )}

      {step === 3 && (
        <View testID="welcome-hours-card" onLayout={onHoursLayout} style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>
            How many hours do you set aside for schoolwork each week?
          </Text>
          <Text testID="welcome-hours-note" style={styles.body}>Time outside class. You can change it anytime.</Text>
          <TextInput
            testID="welcome-hours"
            accessibilityLabel="Hours you set aside each week"
            value={text}
            onChangeText={(value) => {
              setText(value);
              setProblem(null);
            }}
            onSubmitEditing={saveHours}
            keyboardType="number-pad"
            returnKeyType="done"
            selectTextOnFocus
            style={[styles.input, problem !== null && styles.inputProblem]}
          />
          {problem !== null ? (
            <Text testID="welcome-hours-problem" style={styles.problem} accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : (
            <Text style={styles.help}>
              Whole hours, {MIN_WEEKLY_HOURS} to {MAX_WEEKLY_HOURS}.
            </Text>
          )}
          <Pressable
            testID="welcome-save-hours"
            accessibilityRole="button"
            accessibilityState={{ busy: saving }}
            disabled={saving}
            onPress={saveHours}
            style={styles.button}
          >
            <BusyLabel busy={saving} label="Save and continue" busyLabel="Saving…" style={styles.buttonText} />
          </Pressable>
        </View>
      )}

      {step === 4 && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>
            {courseCount === 0 ? 'Add your first course' : 'Add another course'}
          </Text>
          <Text style={styles.body}>
            {courseCount === 0
              ? 'Add a course, then add its syllabus. The app finds the assignments and the week each one is due.'
              : `You have ${courseCount} ${courseCount === 1 ? 'course' : 'courses'}. Add another, then add its syllabus. The app finds the assignments and the week each one is due.`}
          </Text>
          {courseCount === 0 && onLinkCalendar && (
            <Pressable
              testID="welcome-link-calendar"
              accessibilityRole="button"
              onPress={onLinkCalendar}
              style={styles.button}
            >
              <Text style={styles.buttonText}>Link Moodle calendar</Text>
            </Pressable>
          )}
          {courseCount === 0 && onAddSyllabus && (
            <Pressable
              testID="welcome-add-syllabus"
              accessibilityRole="button"
              onPress={onAddSyllabus}
              style={styles.button}
            >
              <Text style={styles.buttonText}>Add a syllabus</Text>
            </Pressable>
          )}
          <Pressable testID="welcome-add-course" accessibilityRole="button" onPress={onAddCourse} style={styles.button}>
            <Text style={styles.buttonText}>Add a course</Text>
          </Pressable>
          <Pressable testID="welcome-later" accessibilityRole="button" style={theme.touchTarget} onPress={onClose}>
            <Text style={styles.later}>Later</Text>
          </Pressable>
          <Text style={styles.help}>You can open this again from the ? on Forecast.</Text>
        </View>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  startOver: { minHeight: 44, justifyContent: 'center' },
  page: { padding: theme.space.lg, gap: theme.space.lg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  step: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.muted },
  link: { fontSize: 14, fontWeight: '600', color: theme.accent },
  card: { backgroundColor: theme.surface, padding: theme.space.lg, borderRadius: theme.radius, gap: theme.space.md },
  title: { fontSize: 20, fontWeight: '700', color: theme.ink },
  body: { fontSize: 16, lineHeight: 24, color: theme.muted },
  input: {
    width: 96,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
    fontSize: 18,
    color: theme.ink,
    backgroundColor: theme.bg,
  },
  inputProblem: { borderColor: theme.heavy },
  help: { fontSize: 12, color: theme.muted },
  problem: { fontSize: 12, fontWeight: '600', color: theme.heavy },
  button: {
    backgroundColor: theme.accent,
    padding: theme.space.md,
    borderRadius: theme.radius,
    minHeight: 48,
    justifyContent: 'center',
  },
  buttonText: { color: theme.surface, fontWeight: '600', fontSize: 16, textAlign: 'center' },
  later: { fontSize: 16, fontWeight: '600', color: theme.accent, textAlign: 'center' },
});
