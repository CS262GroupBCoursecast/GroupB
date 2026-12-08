import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { CalendarLinkCard } from '../components/CalendarLinkCard';
import { Theme, useStyles } from '../theme';

export default function CalendarLinkScreen() {
  const styles = useStyles(makeStyles);

  if (process.env.EXPO_PUBLIC_USE_FIXTURE === '1') {
    return (
      <Text style={styles.note}>
        Linking your Moodle calendar requires a server connection.
      </Text>
    );
  }

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
    >
      <Text style={styles.note}>
        Connect your Moodle calendar to review upcoming assignments.
        You may need to add courses before importing assignments.
      </Text>
      <CalendarLinkCard />
    </ScrollView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  content: {
    padding: theme.space.md,
    gap: theme.space.md,
  },
  note: {
    padding: theme.space.sm,
    color: theme.muted,
    fontSize: 14,
    lineHeight: 21,
  },
});
