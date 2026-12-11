import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { courseQuery } from '../lib/calendar-courses';
import { joinCatalogCourse, useCatalogMatch } from '../lib/catalog-match';
import { Course } from '../lib/types';
import { Theme, useStyles, useTheme } from '../theme';
import { CoursePicker } from './CoursePicker';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

type Props = {
  /** Moodle's name for the course, or null for an event that names none. */
  label: string | null;
  /** The first event's title, to name an event with no course. */
  eventTitle: string;
  count: number;
  courses: Course[];
  /** The course its events go in, or null until the student chooses. */
  courseId: string | null;
  /** True when the server matched the course, rather than the student. */
  matched: boolean;
  skipped: boolean;
  disabled: boolean;
  onPlace: (id: string) => void;
  onAdded: (course: Course) => void;
  onBusyChange: (busy: boolean) => void;
  onSkip: () => void;
  onUndoSkip: () => void;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * #318, step 1 of a Moodle import: one card per Moodle course (#263), which
 * the student settles once for all its events. A course that matches one of
 * theirs is already chosen ("Matched"); one they don't have yet offers Join
 * when the catalog has exactly its code (one tap), or Add (the catalog,
 * searched for its code), then Other course or Skip; an event that names no
 * course starts skipped. Each choice is a real button with its state, kept
 * on one row at phone width with Skip as a quiet action at its end, and the
 * card says which still needs a choice. A course added from here is
 * confirmed on the card.
 */
export function CourseChoiceCard({
  label, eventTitle, count, courses, courseId, matched, skipped, disabled,
  onPlace, onAdded, onBusyChange, onSkip, onUndoSkip,
}: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState<'list' | 'catalog' | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinProblem, setJoinProblem] = useState<string | null>(null);
  const name = label ?? eventTitle;
  const chosen = courses.find((course) => course.id === courseId) ?? null;
  const decided = skipped || chosen !== null;
  const suggested = label ? courseQuery(label) : null;
  const catalog = useCatalogMatch(chosen === null ? suggested : null);

  const addedCourse = (course: Course) => {
    setOpen(null);
    setAdded(course.code);
    onAdded(course);
  };

  const join = async () => {
    if (!catalog || joining) return;
    setJoining(true);
    setJoinProblem(null);
    onBusyChange(true);
    try {
      addedCourse(await joinCatalogCourse(catalog));
    } catch (error) {
      setJoinProblem((error as Error).message);
    } finally {
      setJoining(false);
      onBusyChange(false);
    }
  };

  const sub = label
    ? `${plural(count, 'assignment', 'assignments')}${!decided ? ' · not in your courses yet' : ''}`
    : `${plural(count, 'event', 'events')}: ${eventTitle}`;
  const status = skipped ? 'Skipped' : chosen ? (matched ? 'Matched' : 'Chosen') : 'Choose';

  const choose = (id: string) => {
    setOpen(null);
    onPlace(id);
  };

  return (
    <View testID="course-choice" style={[styles.card, !decided && styles.cardOpen]}>
      <View style={styles.top}>
        <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name="school-outline" size={20} color={theme.accent} />
        </View>
        <View style={styles.words}>
          <Text accessibilityRole="header" style={styles.name}>{label ?? 'No course in Moodle'}</Text>
          <Text style={styles.sub}>{sub}</Text>
        </View>
        <View testID="course-choice-status" style={styles.status}>
          {decided && <Ionicons name="checkmark-circle-outline" size={14} color={theme.calm}
            accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />}
          <Text style={[styles.statusText, { color: decided ? theme.calm : theme.moderate }]}>{status}</Text>
        </View>
      </View>

      <View style={styles.choiceRow}>
        {chosen !== null ? (
          <Choice icon="checkmark-circle-outline" text={`Use ${chosen.code}`} on={!skipped}
            label={`Use ${chosen.code} for ${name}`} disabled={disabled}
            onPress={() => (skipped ? onUndoSkip() : undefined)} />
        ) : catalog !== null ? (
          <Choice icon="add" text={joining ? 'Joining…' : `Join ${catalog.code}`} fill={!skipped}
            label={`Join ${catalog.code} for ${name}`} disabled={disabled || joining} onPress={() => void join()} />
        ) : suggested !== null && (
          <Choice icon="add" text={`Add ${suggested}`} fill={!skipped && open !== 'catalog'} on={open === 'catalog'}
            label={`Add a course for ${name}`} disabled={disabled}
            onPress={() => setOpen(open === 'catalog' ? null : 'catalog')} />
        )}
        <Choice text={label ? 'Other course' : 'Choose a course'} on={open === 'list'}
          label={`${label ? 'Use another course' : 'Choose a course'} for ${name}`} disabled={disabled}
          onPress={() => setOpen(open === 'list' ? null : 'list')} />
        <Pressable accessibilityRole="button" accessibilityLabel={skipped ? `Undo skip ${name}` : `Skip ${name} for this import`}
          accessibilityState={{ selected: skipped, disabled }} disabled={disabled}
          onPress={() => (skipped ? onUndoSkip() : onSkip())} style={styles.skip}>
          <Text style={styles.skipText}>{skipped ? 'Undo skip' : 'Skip'}</Text>
        </Pressable>
      </View>

      {joinProblem !== null && (
        <Text accessibilityRole="alert" style={styles.problem}>{joinProblem}</Text>
      )}

      {added !== null && chosen?.code === added && !skipped && (
        <View testID="course-choice-added" style={styles.added}>
          <Ionicons name="checkmark-circle" size={16} color={theme.calm}
            accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <Text style={styles.addedText}>{`${added} added to your semester.`}</Text>
        </View>
      )}

      {open === 'list' && (
        <View style={styles.list}>
          <Text style={styles.sub}>Your courses</Text>
          <View style={styles.choices}>
            {courses.map((course) => (
              <Choice key={course.id} text={course.code} on={course.id === courseId && !skipped}
                label={`Put ${name} in ${course.code}`} disabled={disabled}
                onPress={() => choose(course.id)} />
            ))}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Find a course in the catalog for ${name}`}
            disabled={disabled} style={theme.touchTarget} onPress={() => setOpen('catalog')}>
            <Text style={styles.link}>Not listed? Find it in the catalog</Text>
          </Pressable>
        </View>
      )}

      {open === 'catalog' && (
        <View style={styles.list}>
          <CoursePicker initialQuery={label ? courseQuery(label) : ''} disabled={disabled} onBusyChange={onBusyChange}
            onAdded={addedCourse} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Cancel course search for ${name}`}
            disabled={disabled} style={theme.touchTarget} onPress={() => setOpen(null)}>
            <Text style={styles.link}>Cancel</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** One choice on the card: a pill that says whether it is the one chosen. */
function Choice({ text, label, icon, on = false, fill = false, disabled, onPress }: {
  text: string;
  label?: string;
  icon?: IconName;
  on?: boolean;
  fill?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const color = fill ? theme.onAccent : on ? theme.accent : theme.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? text}
      accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress}
      style={[styles.pill, on && styles.pillOn, fill && styles.pillFill]}>
      {icon && <Ionicons name={icon} size={16} color={color}
        accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />}
      <Text style={[styles.pillText, { color }]}>{text}</Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  card: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: theme.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  cardOpen: { borderColor: theme.moderate },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: '700', color: theme.ink },
  sub: { fontSize: 12, color: theme.muted },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statusText: { fontSize: 12, fontWeight: '700' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  // One row at phone width: the course choices, then Skip as a quiet action at the end.
  choiceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  skip: { ...theme.touchTarget, marginLeft: 'auto', paddingHorizontal: 6, alignItems: 'flex-end' },
  skipText: { fontSize: 13, fontWeight: '700', color: theme.muted },
  problem: { fontSize: 13, fontWeight: '600', color: theme.heavy },
  added: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  addedText: { fontSize: 13, fontWeight: '600', color: theme.ink },
  pill: {
    ...theme.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: theme.rule,
    borderRadius: 999,
    paddingHorizontal: 10,
  },
  pillOn: { backgroundColor: theme.accentSoft, borderColor: theme.accent },
  pillFill: { backgroundColor: theme.accent, borderColor: theme.accent },
  pillText: { fontSize: 13, fontWeight: '700' },
  list: { gap: theme.space.sm },
  link: { color: theme.accent, fontWeight: '700', fontSize: 14 },
});
