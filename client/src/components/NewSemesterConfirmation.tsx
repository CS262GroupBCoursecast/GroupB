import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles, useTheme } from '../theme';
import { BusyLabel } from './Busy';

const semesterChanges = [
  {
    label: 'Removed',
    icon: 'close-circle',
    tone: 'heavy',
    items: ['Courses', 'Assignments', 'Hours for single weeks', 'Check-ins', 'Moodle imports and skipped events', 'Start date'],
  },
  {
    label: 'Kept',
    icon: 'checkmark-circle',
    tone: 'accent',
    items: ['Your account', 'Hours a week', 'Semester length', 'Moodle link', 'Shared course catalog'],
  },
] as const;

/** #305: an explicit confirmation on every platform, including web. No reset runs on mount. */
export function NewSemesterConfirmation({ onComplete, onCancel }: {
  onComplete: () => void;
  onCancel: () => void;
}) {
  const { startNewSemester } = useSemester();
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const clear = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      await startNewSemester();
    } catch {
      setError('Could not start a new semester. Check your connection and try again.');
      pending.current = false;
      setBusy(false);
      return;
    }
    onComplete();
  };
  return (
    <View testID="new-semester-confirmation" style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>Clear your current semester?</Text>
      <View style={styles.changes}>
        {semesterChanges.map(({ label, icon, tone, items }) => (
          <View key={label} style={styles.changeGroup}>
            <View style={styles.changeHeader}>
              <Ionicons name={icon} size={18} color={theme[tone]} accessible={false} />
              <Text accessibilityRole="header" style={styles.changeTitle}>{label}</Text>
            </View>
            <View role="list" accessibilityLabel={label} style={styles.items}>
              {items.map((item) => <Text key={item} role="listitem" style={styles.item}>{item}</Text>)}
            </View>
          </View>
        ))}
      </View>
      {error !== null && <Text testID="new-semester-problem" accessibilityRole="alert" style={styles.problem}>{error}</Text>}
      <Text style={styles.warning}>This can&apos;t be undone.</Text>
      <View style={styles.buttons}>
        <Pressable testID="new-semester-confirm" accessibilityRole="button"
          accessibilityState={{ busy, disabled: busy }} disabled={busy}
          onPress={() => { void clear(); }} style={styles.confirm}>
          <BusyLabel busy={busy} label="Clear and start a new semester" busyLabel="Starting…" style={styles.confirmText} />
        </Pressable>
        <Pressable testID="new-semester-cancel" accessibilityRole="button"
          accessibilityState={{ disabled: busy }} disabled={busy} onPress={onCancel} style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  panel: { padding: theme.space.md, gap: theme.space.sm },
  title: { fontSize: 16, fontWeight: '700', color: theme.ink },
  changes: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  changeGroup: {
    flexBasis: 132,
    flexGrow: 1,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    padding: theme.space.sm,
    gap: theme.space.xs,
  },
  changeHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs },
  changeTitle: { fontSize: 14, fontWeight: '700', color: theme.ink },
  items: { gap: theme.space.xs },
  item: { fontSize: 14, color: theme.ink, lineHeight: 19 },
  warning: { fontSize: 14, fontWeight: '600', color: theme.heavy },
  problem: { fontSize: 14, color: theme.heavy },
  buttons: { gap: theme.space.sm },
  confirm: { ...theme.touchTarget, backgroundColor: theme.heavy, padding: theme.space.sm, borderRadius: theme.radius, alignItems: 'center' },
  confirmText: { color: theme.bg, fontSize: 15, fontWeight: '700' },
  cancel: { ...theme.touchTarget, alignItems: 'center' },
  cancelText: { color: theme.accent, fontSize: 15, fontWeight: '600' },
});
