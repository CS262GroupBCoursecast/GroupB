import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { categoryOf } from '../lib/categories';
import { Task } from '../lib/types';
import { hoursLabel } from '../lib/workload';
import { lightTheme, Theme, useStyles, useTheme } from '../theme';
import { BusyBars } from './Busy';
import { CategoryTile } from './CategoryTile';
import { EstimateEditor } from './EstimateEditor';

type Props = {
  task: Task;
  courseCode: string;
  /** The week the task was due, when it is overdue. */
  overdueSince: number | null;
  /** Not yet due, but the week to begin it has arrived. */
  startNow: boolean;
  /** Due after the semester's last week, because the semester was shortened (#320). */
  afterSemester?: boolean;
  onDone: () => void;
  /** Saves a first estimate. Rejects when it could not be saved. */
  onEstimate: (hours: number) => Promise<void>;
  /** Opens the assignment's details (US-44). Without it, the row does not open. */
  onOpen?: () => void;
  /**
   * US-45: the task was just ticked done. It stays in its place, looking done,
   * with Undo, until the hours question under it is answered or skipped.
   */
  markedDone?: boolean;
  /** Marks the task not done again. Used while `markedDone` is true. */
  onUndo?: () => void;
  savingDone?: boolean;
};

/**
 * One assignment as a row: category tile, title/details, and a labelled Done
 * checkbox. Tapping the tile or title opens the details (US-44).
 */
export function TaskRow({
  task,
  courseCode,
  overdueSince,
  startNow,
  afterSemester = false,
  onDone,
  onEstimate,
  onOpen,
  markedDone = false,
  onUndo,
  savingDone = false,
}: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  /** The line under the title: overdue, course, hours (or the estimate box), start now. */
  const meta = (estimateBox: React.ReactNode) => (
    <View style={styles.meta}>
      {overdueSince !== null && (
        <Text style={[styles.metaText, styles.overdue]}>Was week {overdueSince}</Text>
      )}
      {afterSemester && (
        <Text testID={`after-semester-${task.id}`} style={[styles.metaText, styles.overdue]}>
          After the semester · week {task.dueWeek}
        </Text>
      )}
      <Text style={styles.metaText}>{courseCode}</Text>
      {task.estimatedHours !== null ? (
        <Text style={styles.metaText}>{hoursLabel(task.estimatedHours)}</Text>
      ) : (
        estimateBox
      )}
      {startNow && <Text style={[styles.metaText, styles.startNow]}>Start this week</Text>}
    </View>
  );

  return (
    <View testID={`row-${task.id}`} style={styles.row}>
      {/*
        Tapping the tile or the title opens the details (US-44). The line under
        the title opens them too, except while it holds the Add estimate box:
        a text box inside something that opens on press would open the details
        when tapped instead of taking the hours (TJ's bug list), so that line
        sits outside the pressable area. Screen readers reach the same action
        through the title.
      */}
      <View style={styles.openArea}>
        <Pressable
          testID={`open-${task.id}`}
          accessible={false}
          disabled={onOpen === undefined}
          onPress={onOpen}
          style={styles.openTop}
        >
          <CategoryTile category={categoryOf(task)} />

          <View style={styles.main}>
            <View style={styles.titleRow}>
              <Text
                style={[styles.title, markedDone && styles.titleDone]}
                accessibilityRole={onOpen ? 'button' : undefined}
                accessibilityLabel={onOpen ? `${task.title}, ${courseCode}` : undefined}
                accessibilityHint={onOpen ? 'Opens its details' : undefined}
                onPress={onOpen}
              >
                {task.title}
              </Text>
              {onOpen && <Ionicons name="chevron-forward" size={14} color={theme.faint} />}
            </View>
            {task.estimatedHours !== null && meta(null)}
          </View>
        </Pressable>

        {task.estimatedHours === null && (
          <View style={styles.below}>
            {meta(<EstimateEditor taskId={task.id} title={task.title} onSave={onEstimate} />)}
          </View>
        )}

        {markedDone && (
          <View style={[styles.meta, styles.below]}>
            <Text style={[styles.metaText, styles.markedDone]}>Marked done</Text>
            <Pressable
              testID={`row-undo-${task.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Undo marking ${task.title} done`}
              disabled={savingDone}
              style={theme.touchTarget}
              onPress={onUndo}
            >
              <Text style={styles.undo}>Undo</Text>
            </Pressable>
          </View>
        )}
      </View>

      <Pressable
        testID={`done-${task.id}`}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: markedDone, disabled: savingDone }}
        accessibilityLabel={markedDone ? `Mark ${task.title} not done` : `Mark ${task.title} done`}
        accessibilityHint={markedDone ? 'Puts its hours back on the forecast' : 'Takes its hours off the forecast'}
        hitSlop={10}
        disabled={savingDone}
        style={[styles.doneButton, markedDone && styles.doneButtonOn, savingDone && styles.doneButtonBusy]}
        onPress={markedDone ? onUndo : onDone}
      >
        {savingDone ? (
          <BusyBars size="small" testID={`done-busy-${task.id}`} color={markedDone ? theme.surface : theme.accent} />
        ) : (
          <Ionicons
            name="checkmark"
            size={18}
            color={markedDone ? theme.surface : theme.accent}
          />
        )}
        <Text style={[styles.doneLabel, markedDone && styles.doneLabelOn]}>Done</Text>
      </Pressable>
    </View>
  );
}

/** The category tile's width plus the gap after it, so lines under the title line up with it. */
const TILE_INDENT = 32 + lightTheme.space.sm; // spacing is the same in light and dark

const makeStyles = (theme: Theme) => StyleSheet.create({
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
  openArea: { flex: 1, gap: 2 },
  doneButton: {
    minHeight: 44, minWidth: 76, flexShrink: 0, borderRadius: 22,
    borderWidth: 1.5, borderColor: theme.accent, backgroundColor: theme.surface,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 10,
  },
  doneButtonOn: { backgroundColor: theme.accent },
  doneButtonBusy: { opacity: 0.6 },
  doneLabel: { color: theme.accent, fontSize: 13, fontWeight: '700' },
  doneLabelOn: { color: theme.surface },
  openTop: { ...theme.touchTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  // Lines under the title that sit outside the pressable area line up with the title.
  below: { paddingLeft: TILE_INDENT },
  main: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  title: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: theme.ink },
  titleDone: { color: theme.muted, textDecorationLine: 'line-through' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm },
  metaText: { fontSize: 11, color: theme.muted },
  overdue: { color: theme.heavy, fontWeight: '700' },
  startNow: { color: theme.accent, fontWeight: '700' },
  markedDone: { color: theme.accent, fontWeight: '700' },
  undo: { fontSize: 11, color: theme.accent, fontWeight: '700', textDecorationLine: 'underline' },
});
