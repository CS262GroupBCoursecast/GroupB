import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useAppearance } from '../state/appearance';
import { Theme, useStyles, useTheme } from '../theme';

/**
 * #251: an on/off switch between light and dark, at the top of every tab: a
 * sun on the left for light, a moon on the right for dark, and the one in use
 * in the accent colour. Until the student touches it, the app follows the
 * phone and the switch shows what the phone is set to. Turning it on or off
 * chooses Dark or Light for good. A screen reader hears "Dark mode, switch".
 */
export function DarkModeSwitch() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const { choose } = useAppearance();

  return (
    <View style={styles.row}>
      <Ionicons
        testID="light-icon"
        name={theme.dark ? 'sunny-outline' : 'sunny'}
        size={14}
        color={theme.dark ? theme.faint : theme.accent}
        accessible={false}
      />
      <Switch
        testID="dark-mode-switch"
        accessibilityLabel="Dark mode"
        value={theme.dark}
        onValueChange={(on) => choose(on ? 'dark' : 'light')}
        trackColor={{ false: theme.rule, true: theme.accent }}
        thumbColor={theme.surface}
        ios_backgroundColor={theme.rule}
        style={styles.switch}
      />
      <Ionicons
        testID="dark-icon"
        name={theme.dark ? 'moon' : 'moon-outline'}
        size={13}
        color={theme.dark ? theme.accent : theme.faint}
        accessible={false}
      />
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  /** Smaller than the standard switch, so it sits quietly on the line with the term. */
  switch: { transform: [{ scale: 0.75 }] },
});
