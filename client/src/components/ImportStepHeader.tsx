import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme, useStyles } from '../theme';

/**
 * #318: where the student is in a two-step import: a two-part progress bar,
 * "Step 1 of 2 · Courses", a headline and one line. The same look as the
 * welcome steps (#307).
 */
export function ImportStepHeader({ step, label, title, body }: {
  step: 1 | 2;
  label: string;
  title: string;
  body?: string;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.header}>
      <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.segment, styles.segmentOn]} />
        <View style={[styles.segment, step === 2 && styles.segmentOn]} />
      </View>
      <Text testID="import-step" style={styles.step}>{`Step ${step} of 2 · ${label}`}</Text>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      {body !== undefined && <Text style={styles.body}>{body}</Text>}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  header: { gap: theme.space.sm },
  progress: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: theme.rule },
  segmentOn: { backgroundColor: theme.accent },
  step: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.faint },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: theme.ink },
  body: { fontSize: 15, lineHeight: 22, color: theme.muted },
});
