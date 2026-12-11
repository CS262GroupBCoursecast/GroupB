import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HOURS_WORDS } from '../lib/hours-words';
import { Course, Task } from '../lib/types';
import { earlierStart } from '../lib/tasks';
import { hoursLabel, WeekAssignment, wholeHours } from '../lib/workload';
import { Theme, useStyles } from '../theme';

type Props = {
  week: number;
  /** Total projected hours in the week, matching the bar. */
  hours: number;
  assignments: WeekAssignment[];
  /** Work due this week with no estimate yet. It adds no hours, but is still listed. */
  unestimated?: Task[];
  courses: Course[];
  currentWeek: number;
  /** Same week-specific capacity source as the Forecast bars. */
  capacityOf: (week: number) => number;
  onOpenTask: (id: string) => void;
  /**
   * The week's own hours (#148), on Forecast. Drawn right under the header
   * (#354), so a week with many assignments does not push them down.
   */
  hoursControls?: React.ReactNode;
};

/**
 * Which assignments make up one week of the strip. Tapping a bar shows this,
 * so a tall bar can be traced back to the work that built it.
 */
export function WeekDetail({ week, hours, assignments, unestimated = [], courses, hoursControls, currentWeek, capacityOf, onOpenTask }: Props) {
  const styles = useStyles(makeStyles);
  const courseCode = (id: string) =>
    courses.find((course) => course.id === id)?.code ?? '';

  // One assignment; the whole row opens its details.
  const row = (task: Task, hoursText: string) => {
    const start = earlierStart(task, capacityOf(task.dueWeek));
    return (
      <Pressable key={task.id} style={styles.row} accessibilityRole="button"
        accessibilityLabel={`${task.title}, ${courseCode(task.courseId)}`} onPress={() => onOpenTask(task.id)}>
        <View style={styles.main}>
          <Text style={styles.course}>{courseCode(task.courseId)}</Text>
          <Text style={styles.title}>{task.title}</Text>
          {start !== null && <Text style={styles.start}>{start <= currentWeek ? 'Start now' : `Start in week ${start}`}</Text>}
        </View>
        <Text style={styles.hours}>{hoursText}</Text>
      </Pressable>
    );
  };

  return (
    <View testID="week-detail" style={styles.card}>
      {/* #354: the work against the hours set aside, in one place. */}
      <Text testID="week-detail-header" style={styles.label}>
        {HOURS_WORDS.week.header(week, wholeHours(hours), capacityOf(week))}
      </Text>
      {hoursControls}

      {assignments.length === 0 && unestimated.length === 0 ? (
        <Text style={styles.empty}>No work in week {week}.</Text>
      ) : (
        <>
          {assignments.map(({ task, hours: share }) => row(task, hoursLabel(share)))}
          {unestimated.map((task) => row(task, 'No estimate yet'))}
        </>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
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
  start: { fontSize: 12, color: theme.accent, marginTop: 2 },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.space.xs,
    borderBottomWidth: 1,
    borderBottomColor: theme.rule,
    gap: theme.space.sm,
  },
  main: { flexShrink: 1 },
  course: { fontSize: 10, letterSpacing: 0.6, color: theme.faint, fontWeight: '700' },
  title: { fontSize: 14, fontWeight: '600', color: theme.ink },
  hours: { fontSize: 12, color: theme.muted },
});
