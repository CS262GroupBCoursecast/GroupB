import { useRouter } from 'expo-router';
import React from 'react';
import { SettingsRow } from './SettingsRow';

/** Opens the welcome again (US-47). #315: a row in Settings, no longer the ? in the header. */
export function HelpButton() {
  const router = useRouter();
  return (
    <SettingsRow
      testID="open-welcome"
      icon="book-outline"
      title="How Crunch Week works"
      onPress={() => router.push('/welcome')}
    />
  );
}
