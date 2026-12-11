import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HOURS_WORDS } from '../lib/hours-words';
import { WeekLoad } from '../lib/types';
import { formatHourCount, wholeHours } from '../lib/workload';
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
 *
 * #354: a week with its own hours has its line in the accent colour with its
 * number above, so it reads as "for this week only", not a gap in the dashed
 * line. Until the student first opens a week, `hint` adds a line saying the
 * bars can be tapped.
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
  hint = false,
}: {
  loads: WeekLoad[];
  /** The student's hours a week: the line, unless a week has its own hours. */
  capacity: number;
  currentWeek: number;
  selectedWeek: number;
  wallWeek: number | null;
  onSelectWeek: (week: number) => void;
  /** When given, the line under the strip can change the capacity (US-32). */
  onSaveCapacity?: (hours: number) => Promise<void>;
  /** The hours in each week, where some weeks have their own (#148). Defaults to `capacity`. */
  capacityOf?: (week: number) => number;
  /** Shows "Tap a bar to see a week or change just its hours" under the axis. */
  hint?: boolean;
}) {
  const peak = Math.max(capacity, ...loads.map((l) => Math.max(l.hours, capacityOf(l.week))));
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  // At most ten steps, so the labels never crowd (a week over 100 hours steps by 20 or more).
  const step = peak <= 20 ? 5 : peak <= 100 ? 10 : 10 * Math.ceil(peak / 100);
  // Do not round the peak: the bars and every annotation share the old scale.
  const ticks = Array.from({ length: Math.floor(peak / step) + 1 }, (_, i) => i * step);
  const barHeight = (hours: number) => Math.max(2, (hours / peak) * STRIP_HEIGHT);
  const selectedIndex = loads.findIndex((load) => load.week === selectedWeek);
  const selected = loads[selectedIndex];
  // The label is wider than one bar, so it sits above the taller of its neighbours too.
  const lineBottom = (week: number) => capacityOf(week) / peak * STRIP_HEIGHT;
  const ownWeek = (week: number) => capacityOf(week) !== capacity;
  const neighbours = selected ? loads.slice(Math.max(0, selectedIndex - 1), selectedIndex + 2) : [];
  let labelBottom = selected ? Math.max(...neighbours.map((l) => barHeight(l.hours))) + 4 : 0;
  // Stay clear of a nearby week's own-hours number, which sits just above its line.
  for (const load of neighbours.filter((l) => ownWeek(l.week))) {
    const own = lineBottom(load.week) + 3;
    if (labelBottom > own - 14 && labelBottom < own + 14) labelBottom = own + 15;
  }

  return (
    <View>
      <View style={styles.plotRow}>
        <View testID="hours-scale" accessible={false} accessibilityElementsHidden aria-hidden
          importantForAccessibility="no-hide-descendants" style={styles.scale}>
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
                    ? `Week ${load.week}, ${formatHourCount(wholeHours(load.hours))}`
                    : `Week ${load.week}, ${formatHourCount(wholeHours(load.hours))}, you set aside ${capacityOf(load.week)} that week`
                }
                accessibilityState={{ selected: load.week === selectedWeek }}
                onPress={() => onSelectWeek(load.week)}
                style={[
                  styles.bar,
                  {
                    height: barHeight(load.hours),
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
                bottom: lineBottom(load.week),
              }]}>
              {[0, 1, 2].map((dash) => (
                <View key={dash} testID={`capacity-dash-${load.week}-${dash}`}
                  style={[styles.dash, ownWeek(load.week) && styles.ownDash]} />
              ))}
            </View>
          ))}
          {loads.map((load, i) => ownWeek(load.week) && (
            <View key={`own-${load.week}`} pointerEvents="none" accessible={false}
              accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
              style={[styles.ownLabelBox, {
                left: `${(i + 0.5) / loads.length * 100}%`,
                bottom: lineBottom(load.week) + 3,
              }]}>
              <Text testID={`own-week-line-label-${load.week}`} style={styles.ownLabel}>
                {HOURS_WORDS.week.lineLabel(capacityOf(load.week))}
              </Text>
            </View>
          ))}
          {selected && (
            <View testID="selected-week-hours-box" pointerEvents="none" accessible={false}
              accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
              style={[styles.selectedHoursBox, {
                left: `${(selectedIndex + 0.5) / loads.length * 100}%`,
                bottom: labelBottom,
              }]}>
              <Text testID="selected-week-hours" style={styles.selectedHours}>
                {wholeHours(selected.hours)} h
              </Text>
            </View>
          )}
        </View>
        <View testID="capacity-label-gutter" style={styles.capacityLabelGutter} accessible={false}
          accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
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

      {hint && (
        <View testID="week-bar-hint" style={styles.hint}>
          <Ionicons name="hand-left-outline" size={14} color={theme.accent}
            accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <Text style={styles.hintText}>{HOURS_WORDS.week.barHint}</Text>
        </View>
      )}

      {onSaveCapacity ? (
        <CapacityEditor capacity={capacity} onSave={onSaveCapacity} />
      ) : (
        <Text style={styles.capacityNote}>{HOURS_WORDS.weekly.line(capacity)}</Text>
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
  selectedHoursBox: { position: 'absolute', marginLeft: -16, width: 32, zIndex: 3, backgroundColor: theme.surface },
  selectedHours: { textAlign: 'center', fontSize: 11, lineHeight: 14, color: theme.ink },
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
  ownDash: { height: 2, backgroundColor: theme.accent },
  ownLabelBox: { position: 'absolute', marginLeft: -16, width: 32, zIndex: 3 },
  ownLabel: { textAlign: 'center', fontSize: 10, lineHeight: 13, fontWeight: '700', color: theme.accent },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: theme.space.sm },
  hintText: { flexShrink: 1, fontSize: 12, color: theme.ink },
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
