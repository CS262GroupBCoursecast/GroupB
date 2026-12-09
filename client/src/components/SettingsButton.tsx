import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable } from 'react-native';
import { useTheme } from '../theme';

/**
 * #315: the one control at the top of every tab. It opens Settings, which
 * holds what used to sit in the header: the look, help and log out.
 */
export function SettingsButton() {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Pressable
      testID="open-settings"
      accessibilityRole="button"
      accessibilityLabel="Settings"
      style={[theme.touchTarget, { alignItems: 'center', marginRight: -10 }]}
      onPress={() => router.push('/settings')}
    >
      <Ionicons name="settings-outline" size={26} color={theme.accent} />
    </Pressable>
  );
}
