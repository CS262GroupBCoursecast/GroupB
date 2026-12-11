import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Theme, useStyles, useTheme } from '../theme';
import { BusyLabel } from './Busy';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/**
 * One way to start: an icon, a title and one line. The featured one is
 * filled with the accent; the others are outlined tiles. Welcome step 4
 * (#307) and the empty Forecast, This week and Courses screens (#316) share
 * it, so they look the same.
 *
 * `busy` shows moving bars and the busy title on this tile; `disabled` only
 * waits, for the other tiles while one is busy.
 */
export function ChoiceTile({ testID, icon, title, busyTitle, line, onPress, featured = false, tag, busy = false, disabled = false }: {
  testID: string;
  icon: IconName;
  title: string;
  busyTitle?: string;
  line: string;
  onPress: () => void;
  featured?: boolean;
  tag?: string;
  busy?: boolean;
  disabled?: boolean;
}) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const ink = featured ? theme.onAccent : theme.ink;
  const off = busy || disabled;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${busy && busyTitle ? busyTitle : title}. ${line}`}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[styles.choice, featured && styles.choiceFeatured, disabled && !busy && styles.waiting]}
    >
      <View style={[styles.choiceIcon, featured && styles.choiceIconFeatured]}>
        <Ionicons name={icon} size={22} color={featured ? theme.onAccent : theme.accent} />
      </View>
      <View style={styles.choiceWords}>
        {tag && <Text style={styles.choiceTag}>{tag}</Text>}
        <BusyLabel
          busy={busy}
          label={title}
          busyLabel={busyTitle ?? title}
          style={[styles.choiceTitle, { color: ink }]}
        />
        <Text style={[styles.choiceLine, featured && styles.choiceLineFeatured]}>{line}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={featured ? theme.onAccent : theme.muted} />
    </Pressable>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: theme.rule,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 64,
  },
  choiceFeatured: { backgroundColor: theme.accent, borderColor: theme.accent, paddingVertical: 16 },
  waiting: { opacity: 0.6 },
  choiceIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceIconFeatured: { backgroundColor: theme.dark ? 'rgba(11, 26, 31, 0.14)' : 'rgba(255, 255, 255, 0.16)' },
  choiceWords: { flex: 1, gap: 2, alignItems: 'flex-start' },
  choiceTag: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: theme.onAccentSoft },
  choiceTitle: { fontSize: 16, fontWeight: '700' },
  choiceLine: { fontSize: 13, lineHeight: 18, color: theme.muted },
  choiceLineFeatured: { color: theme.onAccentSoft },
});
