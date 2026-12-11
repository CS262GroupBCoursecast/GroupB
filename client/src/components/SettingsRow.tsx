import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Theme, useStyles, useTheme } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

type Props = {
  icon: IconName;
  title: string;
  /** A second, smaller line under the title. */
  sub?: string;
  /** What it is set to now, on the right. */
  value?: string;
  /** Without it the row is plain text, not a button. */
  onPress?: () => void;
  /** Shown greyed out and not pressable, for something not built yet. */
  disabled?: boolean;
  /** For a row that opens something below it rather than another screen. */
  expanded?: boolean;
  warning?: boolean;
  testID?: string;
  accessibilityLabel?: string;
};

/**
 * #315: one line of the Settings screen: an icon, a title with an optional
 * second line, the current value, and a chevron when it can be opened. At
 * least 44 points tall (#242).
 */
export function SettingsRow({ icon, title, sub, value, onPress, disabled = false, expanded, warning = false, testID, accessibilityLabel }: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const content = (
    <>
      <View style={[styles.icon, warning && styles.warningIcon]}>
        <Ionicons name={icon} size={18} color={warning ? theme.heavy : theme.accent} />
      </View>
      <View style={styles.words}>
        <Text style={[styles.title, warning && styles.warning]}>{title}</Text>
        {sub !== undefined && <Text style={styles.sub}>{sub}</Text>}
      </View>
      {value !== undefined && <Text style={styles.value}>{value}</Text>}
      {onPress !== undefined && (
        <Ionicons
          name={expanded === undefined ? 'chevron-forward' : expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={theme.muted}
        />
      )}
    </>
  );

  if (onPress === undefined) {
    return (
      <View testID={testID} accessible accessibilityLabel={accessibilityLabel} style={[styles.row, disabled && styles.off]}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, value, sub].filter(Boolean).join(', ')}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.row, disabled && styles.off]}
    >
      {content}
    </Pressable>
  );
}

/** A white card that holds rows, with a thin line between them. */
export function SettingsGroup({ children }: { children: React.ReactNode }) {
  const styles = useStyles(makeStyles);
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {rows.map((row, index) => (
        <View key={index} style={index > 0 && styles.divider}>{row}</View>
      ))}
    </View>
  );
}

/** The small capitals above a group. */
export function SettingsSection({ title }: { title: string }) {
  const styles = useStyles(makeStyles);
  return <Text accessibilityRole="header" style={styles.section}>{title}</Text>;
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    minWidth: 44,
    paddingHorizontal: 14,
    paddingVertical: theme.space.sm,
  },
  off: { opacity: 0.45 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: theme.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warningIcon: { backgroundColor: `${theme.heavy}22` },
  words: { flex: 1, gap: 1 },
  title: { fontSize: 16, color: theme.ink },
  warning: { color: theme.heavy },
  sub: { fontSize: 13, color: theme.muted },
  value: { fontSize: 15, color: theme.muted },
  group: { backgroundColor: theme.surface, borderRadius: 14, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: theme.rule },
  section: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.muted,
    marginTop: theme.space.md,
    marginBottom: theme.space.xs,
    marginLeft: theme.space.xs,
  },
});
