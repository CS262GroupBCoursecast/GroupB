import Ionicons from '@expo/vector-icons/Ionicons';
import React, { use, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Task } from '../lib/types';
import { Theme, useStyles, useTheme } from '../theme';

type Props = {
  /** The tasks that are marked done. */
  tasks: Task[];
  courseCode: (courseId: string) => string;
  /** Marks a finished task as not done again. */
  onUndo: (taskId: string) => void;
};

/**
 * The finished work, one line until it is opened. Marking a task done takes it
 * off the This week list, so this is where a mistaken tap is reversed: open the
 * line, tap the filled circle, and the task goes back (US-31).
 *
 * Open by default, so finished work is seen and a mistaken tap is easy to
 * spot (phone review, 1 Dec 2026); Hide closes it. Nothing is drawn when no
 * task is done.
 */
export function CompletedTasks({ tasks, courseCode, onUndo }: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const [open, setOpen] = useState(true);

  if (tasks.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <Pressable
        testID="completed-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Completed, ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`}
        onPress={() => setOpen((current) => !current)}
        style={styles.toggle}
      >
        <Text style={styles.toggleText}>{`Completed (${tasks.length})`}</Text>
        <Text style={styles.chevron}>{open ? 'Hide' : 'Show'}</Text>
      </Pressable>

      {open &&
        tasks.map((task) => (
          <View key={task.id} testID={`completed-${task.id}`} style={styles.row}>
            <View style={styles.main}>
              <Text style={styles.title}>{task.title}</Text>
              <Text style={styles.metaText}>{courseCode(task.courseId)}</Text>
            </View>

            <Pressable
              testID={`undo-${task.id}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: true }}
              accessibilityLabel={`Mark ${task.title} not done`}
              hitSlop={10}
              onPress={() => onUndo(task.id)}
            >
              <Ionicons name="checkmark-circle" size={30} color={theme.accent} />
            </Pressable>
          </View>
        ))}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  wrap: { gap: theme.space.sm },
  toggle: {
    ...theme.touchTarget,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.space.sm,
  },
  toggleText: { fontSize: 13, fontWeight: '700', color: theme.muted },
  chevron: { fontSize: 12, color: theme.faint },
  row: {
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.rule,
    padding: theme.space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
  },
  main: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: '700', color: theme.muted, textDecorationLine: 'line-through' },
  metaText: { fontSize: 11, color: theme.muted },
});
