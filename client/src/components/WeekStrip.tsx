import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { WeekLoad } from '../lib/types';
import { wholeHours } from '../lib/workload';
import { loadColor, Theme, useStyles, useTheme } from '../theme';
import { CapacityEditor } from './CapacityEditor';

const STRIP_HEIGHT = 140;
const SCALE_WIDTH = 30;
const CAPACITY_LABEL_WIDTH = 32;

/**
 * The semester at a glance: one bar per week, height by projected hours,
 * colour by how it sits against the student's capacity. The dashed line
 * is the capacity itself, so "over the line" is literal.
 *
 * The selected week (the current week until the student taps another) is
 * outlined. The current week is numbered in the accent colour, with "Now"
 * under it, and the next week over capacity in the warning colour, so the
 * two weeks that matter can be found without counting.
 */
export function WeekStrip({
  loads,
  capacity,
  currentWeek,
  selectedWeek,
  wallWeek,
  onSelectWeek,
  onSaveCapacity,
  capacityOf = () => capacity,
}: {
  loads: WeekLoad[];
  /** The student's weekly number: the line, unless a week has its own hours. */
  capacity: number;
  currentWeek: number;
  selectedWeek: number;
  wallWeek: number | null;
  onSelectWeek: (week: number) => void;
  /** When given, the line under the strip can change the capacity (US-32). */
  onSaveCapacity?: (hours: number) => Promise<void>;
  /** The hours in each week, where some weeks have their own (#148). Defaults to `capacity`. */
  capacityOf?: (week: number) => number;
}) {
  const peak = Math.max(capacity, ...loads.map((l) => Math.max(l.hours, capacityOf(l.week))));
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const step = peak <= 20 ? 5 : 10;
  // Do not round the peak: the bars and every annotation share the old scale.
  const ticks = Array.from({ length: Math.floor(peak / step) + 1 }, (_, i) => i * step);
  const selectedIndex = loads.findIndex((load) => load.week === selectedWeek);
  const selected = loads[selectedIndex];

  return (
    <View>
      <View style={styles.plotRow}>
        <View testID="hours-scale" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.scale}>
          {ticks.map((tick) => (
            <Text key={tick} testID={`hours-tick-${tick}`}
              style={[styles.scaleLabel, { bottom: tick / peak * STRIP_HEIGHT - 7 }]}>
              {tick === 0 ? '0' : `${tick} h`}
            </Text>
          ))}
        </View>
        <View style={styles.strip}>
          {ticks.map((tick) => (
            <View key={tick} testID={`hours-grid-${tick}`} accessible={false} pointerEvents="none"
              style={[styles.grid, { bottom: tick / peak * STRIP_HEIGHT }]} />
          ))}
        {loads.map((load) => (
          <View key={load.week} style={styles.column}>
            <Pressable
              testID={`week-bar-${load.week}`}
              accessibilityRole="button"
              accessibilityLabel={
                capacityOf(load.week) === capacity
                  ? `Week ${load.week}, ${wholeHours(load.hours)} hours`
                  : `Week ${load.week}, ${wholeHours(load.hours)} hours, you set aside ${capacityOf(load.week)} that week`
              }
              accessibilityState={{ selected: load.week === selectedWeek }}
              onPress={() => onSelectWeek(load.week)}
              style={[
                styles.bar,
                {
                  height: Math.max(2, (load.hours / peak) * STRIP_HEIGHT),
                  backgroundColor: loadColor(load.hours, capacityOf(load.week), theme),
                },
                load.week === selectedWeek && styles.barSelected,
              ]}
            />
          </View>
        ))}
          {/* Real filled dashes also render on iOS, unlike a one-sided dashed border.
              Draw after and above the bars without taking their taps. */}
          {loads.map((load, i) => (
            <View key={`line-${load.week}`} testID={`capacity-line-${load.week}`}
              pointerEvents="none" accessible={false}
              style={[styles.capacityLine, {
                left: `${i / loads.length * 100}%`, width: `${100 / loads.length}%`,
                bottom: capacityOf(load.week) / peak * STRIP_HEIGHT,
              }]}>
              {[0, 1, 2].map((dash) => (
                <View key={dash} testID={`capacity-dash-${load.week}-${dash}`} style={styles.dash} />
              ))}
            </View>
          ))}
          {selected && (
            <Text testID="selected-week-hours" accessible={false} pointerEvents="none"
              style={[styles.selectedHours, {
                left: `${(selectedIndex + 0.5) / loads.length * 100}%`,
                bottom: Math.max(2, selected.hours / peak * STRIP_HEIGHT) + 4,
              }]}>
              {wholeHours(selected.hours)} h
            </Text>
          )}
        </View>
        <View style={styles.capacityLabelGutter} accessible={false} importantForAccessibility="no-hide-descendants">
          <Text testID="capacity-label" style={[styles.capacityLabel, { bottom: capacity / peak * STRIP_HEIGHT - 7 }]}>
            {capacity} h
          </Text>
        </View>
      </View>

      <View style={styles.axis}>
        {loads.map((load) => (
          <View key={load.week} style={styles.axisColumn}>
            <Text
              testID={`week-axis-${load.week}`}
              style={[
                styles.axisLabel,
                load.week === currentWeek && styles.axisNow,
                load.week === wallWeek && styles.axisWall,
              ]}
            >
              {load.week}
            </Text>
            {/* Words as well as colour, so this week can be found without telling colours apart (#161). */}
            {load.week === currentWeek && (
              <Text testID="week-now" style={styles.nowLabel}>
                Now
              </Text>
            )}
          </View>
        ))}
      </View>

      {onSaveCapacity ? (
        <CapacityEditor capacity={capacity} onSave={onSaveCapacity} />
      ) : (
        <Text style={styles.capacityNote}>Dashed line is your {capacity} hours a week</Text>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  plotRow: { flexDirection: 'row', paddingTop: 20 },
  scale: { width: SCALE_WIDTH, height: STRIP_HEIGHT },
  scaleLabel: { position: 'absolute', right: 5, fontSize: 11, lineHeight: 14, color: theme.muted },
  grid: { position: 'absolute', left: 0, right: 0, height: 0.5, backgroundColor: theme.rule },
  capacityLabelGutter: { width: CAPACITY_LABEL_WIDTH, height: STRIP_HEIGHT },
  capacityLabel: { position: 'absolute', right: 0, fontSize: 11, lineHeight: 14, color: theme.muted },
  selectedHours: { position: 'absolute', marginLeft: -16, width: 32, zIndex: 3,
    backgroundColor: theme.surface, textAlign: 'center', fontSize: 11, lineHeight: 14, color: theme.ink },
  strip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: STRIP_HEIGHT,
    borderBottomWidth: 1,
    borderBottomColor: theme.rule,
  },
  capacityLine: {
    position: 'absolute',
    flexDirection: 'row',
    height: 1.5,
    zIndex: 2,
    elevation: 2,
  },
  dash: { height: 1.5, flex: 1, marginHorizontal: 0.75, backgroundColor: theme.muted },
  column: { flex: 1, paddingHorizontal: 1.5, justifyContent: 'flex-end', zIndex: 1 },
  bar: { width: '100%', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  barSelected: { borderWidth: 1.5, borderColor: theme.ink },
  axis: { flexDirection: 'row', marginTop: theme.space.xs, marginLeft: SCALE_WIDTH, marginRight: CAPACITY_LABEL_WIDTH },
  axisColumn: { flex: 1, alignItems: 'center' },
  axisLabel: {
    textAlign: 'center',
    fontSize: 9,
    color: theme.faint,
  },
  axisNow: { color: theme.accent, fontWeight: '700' },
  axisWall: { color: theme.heavy, fontWeight: '700' },
  nowLabel: { fontSize: 9, fontWeight: '800', color: theme.accent },
  capacityNote: {
    marginTop: theme.space.sm,
    fontSize: 11,
    color: theme.muted,
  },
});
