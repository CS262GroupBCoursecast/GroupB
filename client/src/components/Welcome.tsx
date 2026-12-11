import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { HOURS_WORDS } from '../lib/hours-words';
import { semesterStartFromDate } from '../lib/week';
import { BusyLabel } from './Busy';
import { ForecastSketch } from './ForecastSketch';
import { HoursPicker, parseWhole, WEEKS_MEASURE } from './HoursPicker';
import { MAX_SEMESTER_WEEKS, MIN_SEMESTER_WEEKS } from '../lib/types';
import { SemesterStartPicker } from './SemesterStartPicker';
import { Theme, useStyles, useTheme } from '../theme';

type Props = {
  /** The student's allocated time now (hours a week), put in the box to start with. */
  capacity: number;
  /** How many courses the student has. Step 4 asks for a first course only when it is 0. */
  courseCount: number;
  /** The day the semester began, as YYYY-MM-DD, or null when none is set (#259). */
  startDate: string | null;
  /** Keeps the start date (#259). Rejects when it could not be kept. */
  onSaveStartDate: (date: string) => Promise<void>;
  /** How many weeks the semester has now (#320), 15 when not set. */
  semesterWeeks?: number;
  /** Keeps the semester length (#320). Without it, step 2 does not ask. Rejects when it could not be kept. */
  onSaveSemesterWeeks?: (weeks: number) => Promise<void>;
  /** True for the welcome right after sign-up: the student must choose a date. */
  requireStartDate?: boolean;
  /** Open the required date step after clearing a semester (#305). */
  initialStep?: 1 | 2;
  /** Keeps the new hours (US-32). Rejects when they could not be kept. */
  onSaveHours: (hours: number) => Promise<void>;
  /** Opens Add a course, the first step to adding a syllabus. */
  onAddCourse: () => void;
  onLinkCalendar?: () => void;
  onAddSyllabus?: () => void;
  /** Loads the sample semester (#262). Without it, step 4 does not offer one. */
  onTrySample?: () => void;
  loadingSample?: boolean;
  sampleError?: string | null;
  /** Leaves the welcome, from Skip or Later. */
  onClose: () => void;
  /** Only supplied for the welcome opened immediately after sign-up. */
  accountEmail?: string | null;
  onStartOver?: () => void;
  /** Where the hours card is, so the screen can keep it above the keyboard (#260). */
  onHoursLayout?: (e: LayoutChangeEvent) => void;
  /** Today, for the week the start date implies. Tests pass a fixed day. */
  today?: Date;
};

const STEPS = 4;

/** "Week 1 starts Monday, Aug 31. That makes this week 15." for a chosen start date. */
export function startDateSummary(date: string, today: Date, semesterWeeks: number = 15): string | null {
  const monday = semesterStartFromDate(date);
  if (monday === null) return null;
  const day = monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const weeks = Math.floor((today.getTime() - monday.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
  const first = `Week 1 starts Monday, ${day}.`;
  if (weeks < 1) return first;
  if (weeks > semesterWeeks) return `${first} That is more than ${semesterWeeks} weeks ago.`;
  return `${first} That makes this week ${weeks}.`;
}

/**
 * US-47 (#162): the short welcome a new account sees once, right after
 * signing up, and that Help on Forecast opens again.
 *
 * Four steps: what the app does, the day the semester began (#259), the hours
 * the student sets aside each week, and adding a course (their first, if they
 * have none) and its syllabus. Skip leaves at any step except the start date
 * right after sign-up, where the week cannot be worked out without it. The
 * words are the ones agreed in US-43 (docs/design/UI_DESIGN.md, "Words we use"):
 * allocated time, heavy week.
 *
 * #307: Back goes to the step before, keeping what was entered; a progress
 * bar shows the step; each step has its icon, and the first steps' choices
 * are tiles. #306: the hours are a large number with minus, plus and quick picks.
 */
export function Welcome({
  capacity, courseCount, startDate, onSaveStartDate, semesterWeeks = 15, onSaveSemesterWeeks, requireStartDate, initialStep = 1, onSaveHours, onAddCourse,
  onLinkCalendar, onAddSyllabus, onTrySample, loadingSample = false, sampleError = null, onClose,
  accountEmail, onStartOver, onHoursLayout, today,
}: Props) {
  const [step, setStep] = useState<number>(initialStep);
  const [text, setText] = useState(String(capacity));
  const [chosen, setChosen] = useState<string | null>(startDate);
  const [startProblem, setStartProblem] = useState<string | null>(null);
  const [weeksText, setWeeksText] = useState(String(semesterWeeks));
  const [savingStart, setSavingStart] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const styles = useStyles(makeStyles);
  const theme = useTheme();

  const saveStartDate = async () => {
    // #320: the length is asked here too, when the screen can save it.
    const weeks = onSaveSemesterWeeks ? parseWhole(weeksText, WEEKS_MEASURE) : null;
    if (onSaveSemesterWeeks && weeks === null) {
      setStartProblem(`Enter whole weeks from ${MIN_SEMESTER_WEEKS} to ${MAX_SEMESTER_WEEKS}.`);
      return;
    }
    if (chosen === null && requireStartDate) {
      setStartProblem('Choose the day your semester starts.');
      return;
    }
    // The same date or length again: nothing to keep, just move on.
    setSavingStart(true);
    try {
      if (chosen !== null && chosen !== startDate) {
        try {
          await onSaveStartDate(chosen);
        } catch {
          setStartProblem('Could not save. Your semester start date is unchanged.');
          return;
        }
      }
      if (onSaveSemesterWeeks && weeks !== null && weeks !== semesterWeeks) {
        try {
          await onSaveSemesterWeeks(weeks);
        } catch {
          setStartProblem(`Could not save. Your semester is still ${semesterWeeks} weeks.`);
          return;
        }
      }
    } finally {
      setSavingStart(false);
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

  const back = () => {
    setStartProblem(null);
    setProblem(null);
    setStep((current) => Math.max(1, current - 1));
  };

  const typedWeeks = parseWhole(weeksText, WEEKS_MEASURE) ?? semesterWeeks;
  const summary = chosen === null ? null : startDateSummary(chosen, today ?? new Date(), typedWeeks);
  const busy = savingStart || saving;

  return (
    <View testID="welcome" style={styles.page}>
      <View style={styles.top}>
        {step > 1 ? (
          <Pressable
            testID="welcome-back"
            accessibilityRole="button"
            accessibilityLabel={`Back to step ${step - 1}`}
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={back}
            style={[theme.touchTarget, styles.backButton]}
          >
            <Ionicons name="chevron-back" size={20} color={theme.accent} />
            <Text style={styles.link}>Back</Text>
          </Pressable>
        ) : <View />}
        {step < STEPS && !(requireStartDate && step === 2) && (
          <Pressable testID="welcome-skip" accessibilityRole="button" style={theme.touchTarget} onPress={onClose}>
            <Text style={styles.link}>Skip</Text>
          </Pressable>
        )}
      </View>

      <View
        testID="welcome-step"
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Step ${step} of ${STEPS}`}
        accessibilityValue={{ min: 1, max: STEPS, now: step }}
        style={styles.progress}
      >
        {Array.from({ length: STEPS }, (_, index) => (
          <View key={index} style={[styles.segment, index < step && styles.segmentOn]} />
        ))}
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
          <Badge icon="bar-chart-outline" />
          <Text accessibilityRole="header" style={styles.title}>
            Plan your weeks before they get heavy
          </Text>
          <ForecastSketch />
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
          <Badge icon="calendar-outline" />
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
          {summary !== null && (
            <View testID="welcome-start-week" style={styles.summary} accessibilityLiveRegion="polite">
              <Ionicons name="checkmark-circle-outline" size={18} color={theme.accent} />
              <Text style={styles.summaryText}>{summary}</Text>
            </View>
          )}
          {onSaveSemesterWeeks && (
            <View testID="welcome-weeks-card" style={styles.weeks}>
              <Text style={styles.weeksLabel}>How many weeks is your semester?</Text>
              <HoursPicker
                testID="welcome-weeks"
                measure={WEEKS_MEASURE}
                text={weeksText}
                fallback={semesterWeeks}
                invalid={startProblem !== null && parseWhole(weeksText, WEEKS_MEASURE) === null}
                onChangeText={(value) => {
                  setWeeksText(value);
                  setStartProblem(null);
                }}
              />
            </View>
          )}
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
          <Badge icon="time-outline" />
          <Text accessibilityRole="header" style={styles.title}>
            {HOURS_WORDS.weekly.question}
          </Text>
          <Text testID="welcome-hours-note" style={styles.body}>Time outside class. You can change it anytime.</Text>
          <HoursPicker
            testID="welcome-hours"
            text={text}
            fallback={capacity}
            invalid={problem !== null}
            onChangeText={(value) => {
              setText(value);
              setProblem(null);
            }}
            onSubmitEditing={saveHours}
          />
          {problem !== null ? (
            <Text testID="welcome-hours-problem" style={styles.problem} accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : (
            <View style={styles.hint}>
              <LineSketch />
              <Text style={styles.hintText}>This is the dashed line on Forecast. Weeks above it are heavy.</Text>
            </View>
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
          <Badge icon="school-outline" />
          <Text accessibilityRole="header" style={styles.title}>
            {courseCount === 0 ? 'Add your first course' : 'Add another course'}
          </Text>
          <Text style={styles.body}>
            {courseCount === 0
              ? 'Add a course, then add its syllabus. The app finds the assignments and the week each one is due.'
              : `You have ${courseCount} ${courseCount === 1 ? 'course' : 'courses'}. Add another, then add its syllabus. The app finds the assignments and the week each one is due.`}
          </Text>
          {courseCount === 0 && onLinkCalendar && (
            <Choice
              testID="welcome-link-calendar"
              featured
              tag="Fastest"
              icon="calendar-outline"
              title="Link Moodle calendar"
              line="Every course and due date comes in for you."
              onPress={onLinkCalendar}
            />
          )}
          {courseCount === 0 && onAddSyllabus && (
            <Choice
              testID="welcome-add-syllabus"
              icon="document-text-outline"
              title="Add a syllabus"
              line="A PDF or pasted text for one course"
              onPress={onAddSyllabus}
            />
          )}
          <Choice
            testID="welcome-add-course"
            icon="add"
            title="Add a course"
            line="Start with the course code"
            onPress={onAddCourse}
          />
          {courseCount === 0 && onTrySample && (
            <Choice
              testID="welcome-try-sample"
              icon="sparkles-outline"
              title="Try a sample semester"
              busyTitle="Loading sample semester"
              line="Look around first. Clear it any time."
              busy={loadingSample}
              onPress={onTrySample}
            />
          )}
          {sampleError !== null && (
            <Text accessibilityRole="alert" style={styles.problem}>{sampleError}</Text>
          )}
          <Pressable testID="welcome-later" accessibilityRole="button" style={theme.touchTarget} onPress={onClose}>
            <Text style={styles.later}>Later</Text>
          </Pressable>
          <Text style={styles.help}>You can open this again from Settings, the gear at the top.</Text>
        </View>
      )}
    </View>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** The round icon at the top of each step's card. */
function Badge({ icon }: { icon: IconName }) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  return (
    <View style={styles.badge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name={icon} size={24} color={theme.accent} />
    </View>
  );
}

/**
 * One way to start on step 4: an icon, a title and one line. The featured one
 * is filled with the accent; the others are outlined tiles.
 */
function Choice({ testID, icon, title, busyTitle, line, onPress, featured = false, tag, busy = false }: {
  testID: string;
  icon: IconName;
  title: string;
  busyTitle?: string;
  line: string;
  onPress: () => void;
  featured?: boolean;
  tag?: string;
  busy?: boolean;
}) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const ink = featured ? theme.onAccent : theme.ink;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${busy && busyTitle ? busyTitle : title}. ${line}`}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={[styles.choice, featured && styles.choiceFeatured]}
    >
      <View style={[styles.choiceIcon, featured && styles.choiceIconFeatured]}>
        <Ionicons name={icon} size={22} color={featured ? theme.onAccent : theme.accent} />
      </View>
      <View style={styles.choiceWords}>
        {tag && <Text style={styles.choiceTag}>{tag}</Text>}
        <BusyLabel
          busy={busy}
          label={title}
          busyLabel={busyTitle ?? title}
          style={[styles.choiceTitle, { color: ink }]}
        />
        <Text style={[styles.choiceLine, featured && styles.choiceLineFeatured]}>{line}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={featured ? theme.onAccent : theme.muted} />
    </Pressable>
  );
}

/** Four tiny bars and the dashed line, beside the hours hint. A picture only. */
function LineSketch() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const bars: [number, string][] = [[12, theme.calm], [26, theme.heavy], [16, theme.calm], [9, theme.calm]];
  return (
    <View style={styles.lineSketch} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {bars.map(([height, color], index) => (
        <View key={index} style={[styles.lineSketchBar, { height, backgroundColor: color }]} />
      ))}
      <View style={styles.lineSketchLine}>
        {Array.from({ length: 7 }, (_, dash) => <View key={dash} style={styles.lineSketchDash} />)}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  startOver: { minHeight: 44, justifyContent: 'center' },
  page: { padding: theme.space.lg, gap: theme.space.md },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  link: { fontSize: 15, fontWeight: '600', color: theme.accent },
  progress: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: theme.rule },
  segmentOn: { backgroundColor: theme.accent },
  card: { backgroundColor: theme.surface, padding: theme.space.lg, borderRadius: 16, gap: theme.space.md },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: theme.ink },
  body: { fontSize: 16, lineHeight: 24, color: theme.muted },
  help: { fontSize: 13, color: theme.muted },
  problem: { fontSize: 13, fontWeight: '600', color: theme.heavy },
  summary: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.space.sm,
    backgroundColor: theme.accentSoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  weeks: { gap: theme.space.sm, paddingTop: theme.space.xs },
  weeksLabel: { fontSize: 15, fontWeight: '700', color: theme.ink },
  summaryText: { flex: 1, fontSize: 14, lineHeight: 20, color: theme.ink },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hintText: { flex: 1, fontSize: 14, lineHeight: 20, color: theme.muted },
  lineSketch: { width: 54, height: 30, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  lineSketchBar: { flex: 1, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  lineSketchLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    opacity: 0.55,
  },
  lineSketchDash: { width: 4, height: 1.5, backgroundColor: theme.ink },
  button: {
    backgroundColor: theme.accent,
    padding: theme.space.md,
    borderRadius: 12,
    minHeight: 52,
    justifyContent: 'center',
  },
  buttonText: { color: theme.onAccent, fontWeight: '700', fontSize: 16, textAlign: 'center' },
  later: { fontSize: 16, fontWeight: '600', color: theme.accent, textAlign: 'center' },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: theme.rule,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 64,
  },
  choiceFeatured: { backgroundColor: theme.accent, borderColor: theme.accent, paddingVertical: 16 },
  choiceIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceIconFeatured: { backgroundColor: theme.dark ? 'rgba(11, 26, 31, 0.14)' : 'rgba(255, 255, 255, 0.16)' },
  choiceWords: { flex: 1, gap: 2, alignItems: 'flex-start' },
  choiceTag: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.onAccentSoft },
  choiceTitle: { fontSize: 16, fontWeight: '700' },
  choiceLine: { fontSize: 13, lineHeight: 18, color: theme.muted },
  choiceLineFeatured: { color: theme.onAccentSoft },
});
