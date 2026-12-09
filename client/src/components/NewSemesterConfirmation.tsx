import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles } from '../theme';
import { BusyLabel } from './Busy';

/** #305: an explicit confirmation on every platform, including web. No reset runs on mount. */
export function NewSemesterConfirmation({ onComplete, onCancel }: {
  onComplete: () => void;
  onCancel: () => void;
}) {
  const { startNewSemester } = useSemester();
  const styles = useStyles(makeStyles);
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
      <Text style={styles.body}>
        This removes your enrolled courses, assignments, week-specific hours, check-ins, and Moodle imports and skipped events. Your semester start date is cleared too. This cannot be undone.
      </Text>
      <Text style={styles.body}>
        Your account, the shared course catalog, your hours a week, your semester length, and your saved Moodle link stay. Next, choose the start date for your new semester.
      </Text>
      {error !== null && <Text testID="new-semester-problem" accessibilityRole="alert" style={styles.problem}>{error}</Text>}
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
  body: { fontSize: 14, color: theme.muted, lineHeight: 20 },
  problem: { fontSize: 14, color: theme.heavy },
  buttons: { gap: theme.space.sm },
  confirm: { ...theme.touchTarget, backgroundColor: theme.heavy, padding: theme.space.sm, borderRadius: theme.radius, alignItems: 'center' },
  confirmText: { color: theme.bg, fontSize: 15, fontWeight: '700' },
  cancel: { ...theme.touchTarget, alignItems: 'center' },
  cancelText: { color: theme.accent, fontSize: 15, fontWeight: '600' },
});
