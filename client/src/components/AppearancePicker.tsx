import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { APPEARANCE_CHOICES, useAppearance } from '../state/appearance';
import { Theme, useStyles } from '../theme';

/**
 * #251, #315: Same as phone, Light or Dark, as three buttons side by side in
 * Settings. It replaces the switch that sat at the top of every tab, which
 * could choose Light or Dark but never go back to following the phone.
 */
export function AppearancePicker() {
  const styles = useStyles(makeStyles);
  const { choice, choose } = useAppearance();

  return (
    <View testID="appearance-picker" accessibilityRole="radiogroup" accessibilityLabel="Appearance" style={styles.group}>
      {APPEARANCE_CHOICES.map(({ value, label }) => {
        const chosen = choice === value;
        return (
          <Pressable
            key={value}
            testID={`appearance-${value}`}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: chosen }}
            onPress={() => choose(value)}
            style={[styles.option, chosen && styles.optionOn]}
          >
            <Text style={[styles.label, chosen && styles.labelOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  group: { flexDirection: 'row', gap: 4, padding: 4, backgroundColor: theme.surface, borderRadius: 14 },
  option: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  optionOn: { backgroundColor: theme.accent },
  label: { fontSize: 14, fontWeight: '700', color: theme.ink, textAlign: 'center' },
  labelOn: { color: theme.onAccent },
});
