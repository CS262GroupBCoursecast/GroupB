import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Course, Task } from '../lib/types';
import { hoursLabel, WeekAssignment, wholeHours } from '../lib/workload';
import { theme } from '../theme';

type Props = {
  week: number;
  /** Total projected hours in the week, matching the bar. */
  hours: number;
  assignments: WeekAssignment[];
  /** Work due this week with no estimate yet. It adds no hours, but is still listed. */
  unestimated?: Task[];
  courses: Course[];
  /** Opens an assignment's details (US-44). Without it, the rows do not open. */
  onOpen?: (taskId: string) => void;
  /** Drawn under the assignments: the week's own hours (#148), on Forecast. */
  footer?: React.ReactNode;
};

/**
 * Which assignments make up one week of the strip. Tapping a bar shows this,
 * so a tall bar can be traced back to the work that built it.
 */
export function WeekDetail({ week, hours, assignments, unestimated = [], courses, onOpen, footer }: Props) {
  const courseCode = (id: string) =>
    courses.find((course) => course.id === id)?.code ?? '';

  // One assignment. With onOpen, the whole row opens its details, so work
  // further ahead than This week shows can still be changed (US-44).
  const row = (task: Task, hoursText: string) => (
    <Pressable
      key={task.id}
      testID={`week-detail-row-${task.id}`}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={`${task.title}, ${courseCode(task.courseId)}, ${hoursText}`}
      accessibilityHint={onOpen ? 'Opens its details' : undefined}
      disabled={onOpen === undefined}
      onPress={() => onOpen?.(task.id)}
      style={styles.row}
    >
      <View style={styles.main}>
        <Text style={styles.course}>{courseCode(task.courseId)}</Text>
        <Text style={styles.title}>{task.title}</Text>
      </View>
      <View style={styles.end}>
        <Text style={styles.hours}>{hoursText}</Text>
        {onOpen && <Ionicons name="chevron-forward" size={14} color={theme.faint} />}
      </View>
    </Pressable>
  );

  return (
    <View testID="week-detail" style={styles.card}>
      <Text style={styles.label}>
        Week {week} · {wholeHours(hours)} hours
      </Text>

      {assignments.length === 0 && unestimated.length === 0 ? (
        <Text style={styles.empty}>No work in week {week}.</Text>
      ) : (
        <>
          {assignments.map(({ task, hours: share }) => row(task, hoursLabel(share)))}
          {unestimated.map((task) => row(task, 'No estimate yet'))}
        </>
      )}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.rule,
    padding: theme.space.md,
    gap: theme.space.sm,
  },
  label: {
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.faint,
    fontWeight: '600',
  },
  empty: { fontSize: 13, color: theme.muted },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    // Tall enough to tap comfortably on a phone (the usability test found the targets small).
    minHeight: 44,
    paddingVertical: theme.space.xs,
    borderBottomWidth: 1,
    borderBottomColor: theme.rule,
    gap: theme.space.sm,
  },
  main: { flexShrink: 1 },
  course: { fontSize: 10, letterSpacing: 0.6, color: theme.faint, fontWeight: '700' },
  title: { fontSize: 14, fontWeight: '600', color: theme.ink },
  hours: { fontSize: 12, color: theme.muted },
  end: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
