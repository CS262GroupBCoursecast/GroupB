import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme, useStyles } from '../theme';
import { SettingsButton } from './SettingsButton';
import { WeekChip } from './WeekChip';

type Props = {
  /** A short line above the title that places the screen in the semester. */
  eyebrow: React.ReactNode;
  title: string;
  /** The week of the semester we are in, shown as a chip under the title. */
  week?: number;
  /** How many weeks the semester has (#320), for "Week 3 of 12". */
  weeks?: number;
  /** Anything that goes with the title: a load label, a button. Shown on the line under it, at the right. */
  right?: React.ReactNode;
};

/**
 * The top of every tab: where you are in the semester, a large title, and
 * whatever belongs beside it. It replaces the plain navigation header so each
 * screen opens with a heading that says what it is for (Option A, #96).
 * The Settings gear sits on the top line, beside the eyebrow (#315); it
 * replaced the dark mode switch (#251) and the help and log-out icons.
 *
 * The title has a line of its own. The week chip and the items beside it
 * share the line under it and wrap when they do not fit, so they never
 * squeeze the title: at 375 points, "Week 15 of 15" with Forecast's load
 * pill, help and log-out buttons broke the title as "Forecas" / "t".
 */
export function ScreenHeader({ eyebrow, title, week, weeks, right }: Props) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.header}>
      <View style={styles.top}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <SettingsButton />
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {(week !== undefined || right !== undefined) && (
        <View testID="screen-header-meta" style={styles.meta}>
          {week !== undefined && (
            <View>
              <WeekChip week={week} of={weeks} />
            </View>
          )}
          {right !== undefined && <View style={styles.right}>{right}</View>}
        </View>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  header: { paddingTop: theme.space.sm, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: theme.space.sm,
    rowGap: theme.space.xs,
  },
  eyebrow: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.muted,
  },
  title: { fontSize: 30, fontWeight: '800', color: theme.ink },
  right: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, marginLeft: 'auto' },
});
