import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { confirmAction } from '../lib/confirm';
import { hasSample } from '../lib/sample';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles } from '../theme';
import { BusyLabel } from './Busy';

/**
 * Says the semester on screen is the sample, with a way out of it (#262).
 * Shows nothing once the sample is gone, or with no server to clear it on.
 */
export function SampleBanner() {
  const styles = useStyles(makeStyles);
  const { semester, canClearSample, clearSample } = useSemester();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canClearSample || !hasSample(semester)) return null;

  const clear = () => {
    setBusy(true);
    setError(null);
    clearSample()
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };

  return (
    <View testID="sample-banner" style={styles.card}>
      <Text style={styles.text}>
        <Text style={styles.strong}>This is a sample semester.</Text>{' '}
        {"Clear it when you're ready to add your own courses."}
      </Text>
      <Pressable
        testID="clear-sample"
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() =>
          confirmAction({
            title: 'Clear the sample semester?',
            message: 'The sample courses and assignments go away. Anything you added yourself stays.',
            confirmText: 'Clear sample',
            onConfirm: clear,
          })
        }
        style={styles.button}
      >
        <BusyLabel busy={busy} label="Clear sample" busyLabel="Clearing sample" style={styles.buttonText} />
      </Pressable>
      {error !== null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  card: {
    backgroundColor: theme.accentSoft,
    padding: theme.space.md,
    borderRadius: theme.radius,
    gap: theme.space.sm,
  },
  text: { fontSize: 15, lineHeight: 22, color: theme.ink },
  strong: { fontWeight: '700' },
  button: {
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderColor: theme.accent,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.md,
    minHeight: 44,
    justifyContent: 'center',
  },
  buttonText: { color: theme.accent, fontWeight: '600', fontSize: 15 },
  error: { fontSize: 14, color: theme.heavy },
});