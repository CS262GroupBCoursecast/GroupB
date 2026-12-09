import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { useOptionalSession } from '../state/session';
import { Theme, useStyles, useTheme } from '../theme';

/** What a screen reader says for either button: the action and who is signed in. */
function logOutLabel(email: string | null): string {
  return email ? `Log out ${email}` : 'Log out';
}

/**
 * Asks before signing out (usability test, 30 Nov 2026: one tap next to Help
 * ended the session). On a phone this is the system dialog; on the web, where
 * Alert shows nothing, it is the browser's own confirm.
 */
function confirmLogOut(email: string | null, signOut: () => void) {
  if (Platform.OS === 'web') {
    const confirm = (globalThis as { confirm?: (message: string) => boolean }).confirm;
    if (confirm === undefined || confirm(email ? `Log out of ${email}?` : 'Log out?')) signOut();
    return;
  }
  Alert.alert('Log out?', email ? `You are signed in as ${email}.` : 'You will need to log in again.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Log out', style: 'destructive', onPress: signOut },
  ]);
}

/**
 * Signs the student out, after asking, which takes them back to the Log in
 * screen (the root layout only shows the app to someone signed in). #315: a
 * row at the foot of Settings, in the warning colour, no longer an icon in
 * the header. Draws nothing when shown without a session, as in tests and
 * previews.
 */
export function LogOutButton() {
  const session = useOptionalSession();
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  if (session === null) return null;

  return (
    <Pressable
      testID="log-out"
      accessibilityRole="button"
      accessibilityLabel={logOutLabel(session.email)}
      style={[theme.touchTarget, styles.row]}
      onPress={() => confirmLogOut(session.email, session.signOut)}
    >
      <Ionicons name="log-out-outline" size={20} color={theme.heavy} />
      <Text style={styles.rowText}>Log out</Text>
    </Pressable>
  );
}

/**
 * The same action as a line of text, for the loading and error screens.
 * They replace the whole app until the semester arrives, so without this a
 * student whose semester never loads could not sign out or switch email.
 */
export function LogOutLink() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const session = useOptionalSession();
  if (session === null) return null;

  return (
    <Pressable
      testID="log-out"
      accessibilityRole="button"
      accessibilityLabel={logOutLabel(session.email)}
      style={theme.touchTarget}
      onPress={session.signOut}
    >
      <Text style={styles.link}>Log out</Text>
    </Pressable>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  link: { fontSize: 14, fontWeight: '600', color: theme.accent },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.sm },
  rowText: { fontSize: 16, fontWeight: '700', color: theme.heavy },
});
