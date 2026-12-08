import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LoadBand, loadBand } from '../lib/workload';
import { loadColor, Theme, useStyles, useTheme } from '../theme';

export const WORDS: Record<LoadBand, string> = {
  calm: 'Light week',
  moderate: 'Busy week',
  heavy: 'Heavy week',
};

/**
 * A short label for how a week sits against capacity: Light week, Busy week
 * or Heavy week, so the header says it before any number. The dot and the tint carry the load
 * colour; the word is in ink, because the load colours are too light to read
 * as small text on their own tint (Busy was 2.4 to 1).
 */
export function LoadPill({ hours, capacity }: { hours: number; capacity: number }) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const band = loadBand(hours, capacity);
  const color = loadColor(hours, capacity, theme);

  return (
    <View
      testID="load-pill"
      accessible
      accessibilityLabel={`This week is ${WORDS[band].replace(' week', '').toLowerCase()}`}
      // The band colour at about 13% opacity (two hex digits of alpha).
      style={[styles.pill, { backgroundColor: `${color}22` }]}
    >
      <View testID="load-pill-dot" style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.text}>{WORDS[band]}</Text>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { fontSize: 13, fontWeight: '800', color: theme.ink },
});
