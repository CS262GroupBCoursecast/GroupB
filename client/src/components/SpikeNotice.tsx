import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { UpcomingSpike } from '../lib/difficulty';
import { Capacity, capacityIn, formatHourCount, wholeHours } from '../lib/workload';
import { loadColor, Theme, useStyles, useTheme } from '../theme';

type Props = {
  notices: UpcomingSpike[];
  /** The hours the student has: the same every week, or each week's own (#148). */
  capacity: Capacity;
};

/**
 * Heads-up cards for course spikes in the next few weeks. Each one reads like
 * a calendar entry: the week in a block on the left, the course and its hours
 * on the right, and a bar showing how much of that week the course alone takes.
 */
export function SpikeNotice({ notices, capacity }: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  if (notices.length === 0) return null;

  return (
    <View testID="spike-notices" style={styles.list}>
      {notices.map((notice) => {
        const hours = wholeHours(notice.hours);
        const available = capacityIn(capacity, notice.week);
        const share = Math.min(1, notice.hours / available);
        const color = loadColor(notice.hours, available, theme);

        return (
          <View
            key={`${notice.course.id}-${notice.week}`}
            testID={`spike-notice-${notice.course.id}-${notice.week}`}
            accessible
            accessibilityLabel={`${notice.course.code} busiest week, week ${notice.week}, ${hours} of your ${formatHourCount(available)} set aside outside class`}
            style={styles.card}
          >
            <View style={styles.week}>
              <Text style={styles.weekLabel}>Week</Text>
              <Text style={styles.weekNumber}>{notice.week}</Text>
            </View>
            <View style={styles.body}>
              <Text style={styles.course}>{notice.course.code}</Text>
              <Text style={styles.hours}>
                {hours} of your {available} hours set aside outside class
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${share * 100}%`, backgroundColor: color }]} />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  list: { gap: theme.space.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.rule,
    padding: theme.space.sm,
  },
  week: {
    width: 56,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: theme.accentSoft,
  },
  weekLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.accent,
  },
  weekNumber: { fontSize: 22, fontWeight: '800', color: theme.accent },
  body: { flex: 1, gap: 3 },
  course: { fontSize: 15, fontWeight: '800', color: theme.ink },
  hours: { fontSize: 13, color: theme.muted },
  track: { height: 6, borderRadius: 3, backgroundColor: theme.bg, overflow: 'hidden', marginTop: 2 },
  fill: { height: 6, borderRadius: 3 },
});
