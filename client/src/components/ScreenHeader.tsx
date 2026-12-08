import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme, useStyles } from '../theme';
import { DarkModeSwitch } from './DarkModeSwitch';
import { WeekChip } from './WeekChip';

type Props = {
  /** A short line above the title that places the screen in the semester. */
  eyebrow: React.ReactNode;
  title: string;
  /** The week of the semester we are in, shown as a chip under the title. */
  week?: number;
  /** Anything that belongs beside the title: a load label, a button. */
  right?: React.ReactNode;
};

/**
 * The top of every tab: where you are in the semester, a large title, and
 * whatever belongs beside it. It replaces the plain navigation header so each
 * screen opens with a heading that says what it is for (Option A, #96).
 * The dark mode switch sits on the top line, beside the eyebrow (#251).
 */
export function ScreenHeader({ eyebrow, title, week, right }: Props) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.header}>
      <View style={styles.top}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        <DarkModeSwitch />
      </View>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {week !== undefined && <WeekChip week={week} />}
        </View>
        {right !== undefined && <View style={styles.right}>{right}</View>}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  header: { paddingTop: theme.space.sm, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: theme.space.sm,
  },
  text: { flex: 1, gap: 2 },
  eyebrow: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.muted,
  },
  title: { fontSize: 30, fontWeight: '800', color: theme.ink },
  right: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, paddingBottom: 4 },
});
