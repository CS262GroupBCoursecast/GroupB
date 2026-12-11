import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { loadColor, Theme, useStyles, useTheme } from '../theme';

/** Ten made-up weeks against 10 hours a week: two of them heavy. */
const SKETCH_HOURS = [3, 5, 7, 6, 9, 14, 8, 4, 5, 11];
/** The heavier of the two, which `example` names. */
const HEAVY_WEEK = 5;
const SKETCH_CAPACITY = 10;
const HEIGHT = 84;
const TOP_HOURS = 15;

/**
 * #307: a small drawing of what Forecast shows, for screens that have no
 * semester yet (the welcome's first step; the empty screens in #316 can use
 * it too). Bars take the load colours from loadBand, so a bar over the dashed
 * line is always heavy. It is a picture only, hidden from screen readers.
 *
 * #316: on the empty Forecast, `example` marks it "Example", so nobody reads
 * it as their own weeks, and names the heavy week over its bar.
 */
export function ForecastSketch({ example = false }: { example?: boolean }) {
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
      {example && <ExampleTag />}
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
        {example && (
          <Text style={[styles.heavy, {
            left: `${(HEAVY_WEEK + 0.5) / SKETCH_HOURS.length * 100}%`,
            bottom: toPx(SKETCH_HOURS[HEAVY_WEEK]) + 3,
          }]}>
            Heavy week
          </Text>
        )}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>Week 1</Text>
        <Text style={styles.axisText}>Week 10</Text>
      </View>
    </View>
  );
}

/** "Example" in the corner of a picture on an empty screen (#316). */
export function ExampleTag() {
  const styles = useStyles(makeStyles);
  return <Text style={styles.tag}>Example</Text>;
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  card: { backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 },
  tag: {
    alignSelf: 'flex-end',
    marginTop: -4,
    marginBottom: 6,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.faint,
  },
  heavy: {
    position: 'absolute',
    width: 80,
    marginLeft: -40,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: theme.heavy,
  },
  bars: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bar: { flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  line: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', opacity: 0.6 },
  dash: { width: 6, height: 2, backgroundColor: theme.muted },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { fontSize: 11, color: theme.faint },
});
