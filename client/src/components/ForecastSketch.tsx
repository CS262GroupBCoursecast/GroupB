import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { loadColor, Theme, useStyles, useTheme } from '../theme';

/** Ten made-up weeks against 10 hours a week: two of them heavy. */
const SKETCH_HOURS = [3, 5, 7, 6, 9, 14, 8, 4, 5, 11];
const SKETCH_CAPACITY = 10;
const HEIGHT = 84;
const TOP_HOURS = 15;

/**
 * #307: a small drawing of what Forecast shows, for screens that have no
 * semester yet (the welcome's first step; the empty screens in #316 can use
 * it too). Bars take the load colours from loadBand, so a bar over the dashed
 * line is always heavy. It is a picture only, hidden from screen readers.
 */
export function ForecastSketch() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const toPx = (hours: number) => Math.round((hours / TOP_HOURS) * HEIGHT);

  return (
    <View
      testID="forecast-sketch"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.card}
    >
      <View style={styles.bars}>
        {SKETCH_HOURS.map((hours, week) => (
          <View
            key={week}
            style={[styles.bar, { height: toPx(hours), backgroundColor: loadColor(hours, SKETCH_CAPACITY, theme) }]}
          />
        ))}
        <View style={[styles.line, { bottom: toPx(SKETCH_CAPACITY) }]}>
          {Array.from({ length: 24 }, (_, dash) => <View key={dash} style={styles.dash} />)}
        </View>
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>Week 1</Text>
        <Text style={styles.axisText}>Week 10</Text>
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  card: { backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 },
  bars: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bar: { flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  line: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', opacity: 0.6 },
  dash: { width: 6, height: 2, backgroundColor: theme.muted },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { fontSize: 11, color: theme.faint },
});
