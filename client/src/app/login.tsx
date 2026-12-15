
/**
 * CRUNCH WEEK — LOGIN SCREEN
 * User Stories: US-27 (Visit Login Screen) / US-19 (Login) / US-20 (Authenticated)
 *
 * The app's front door: it opens on this screen, and signing in opens the
 * tabs (Option A, #96). Log out on Forecast comes back here.
 *
 * - Log in with an email and password, or switch to Create account, which
 *   also asks for a name (docs/design/LOGIN_DESIGN.md: email and password only).
 * - Password characters are hidden by default, with a Show / Hide control.
 * - Empty fields, an email that does not look valid, and (for a new
 *   account) a password under the server's 8 characters are caught here,
 *   before asking the server.
 * - Login credential refusals use neutral typo guidance. Sign-up and other
 *   errors keep their existing messages. Errors are drawn above every field,
 *   and the keyboard closes when an error arrives, so it is never
 *   hidden behind the keyboard on a phone, even when a field is tapped again
 *   (issue #157).
 * - In sample-data mode (no server) any email and password open the app,
 *   and a note under the form says so.
 *
 * Testing: client/src/__tests__/login.test.tsx and login-accounts.test.tsx
 */

import React, { useState } from 'react';
import { Image, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useKeepAboveKeyboard } from '../lib/keep-above-keyboard';
import { useSession } from '../state/session';
import { checkEmail, EmailCheck } from '../lib/email-check';
import { loginRefusalMessage } from '../lib/auth';
import { Theme, useStyles, useTheme } from '../theme';
import { BusyLabel } from '../components/Busy';

/** The server refuses shorter passwords (docs/design/LOGIN_DESIGN.md), so say so first. */
const MIN_PASSWORD_LENGTH = 8;

type Mode = 'logIn' | 'signUp';

/** What each form says, so the two cannot drift apart. */
const WORDING: Record<
  Mode,
  { title: string; submit: string; busy: string; switchTo: string; missing: string }
> = {
  logIn: {
    title: 'Welcome back',
    submit: 'Log in',
    busy: 'Logging in…',
    switchTo: 'New here? Create an account',
    missing: 'Please enter your email and password.',
  },
  signUp: {
    title: 'Create your account',
    submit: 'Create account',
    busy: 'Creating account…',
    switchTo: 'Already have an account? Log in',
    missing: 'Please enter your name, email and password.',
  },
};

/** The problem with what was typed, before asking the server, or null if there is none. */
function formProblem(mode: Mode, name: string, email: string, password: string): string | null {
  if (!email || !password || (mode === 'signUp' && !name)) return WORDING[mode].missing;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Please enter a valid email address.';
  if (mode === 'signUp' && password.length < MIN_PASSWORD_LENGTH) {
    return `Please choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

/** US-27 and US-20: the login screen, and the first screen of the app. */
export default function LoginScreen() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const session = useSession();
  const [mode, setMode] = useState<Mode>(session.signUpEmail ? 'signUp' : 'logIn');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(session.signUpEmail ?? '');
  const [emailNote, setEmailNote] = useState<EmailCheck | null>(null);
  const [checkedEmail, setCheckedEmail] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  // The session's notice ("your session has ended") shows until the student starts typing.
  const [noticeRead, setNoticeRead] = useState(false);
  const wording = WORDING[mode];

  /** Every field change clears the old message, so it never describes stale input. */
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setMessage('');
    setNoticeRead(true);
  };

  const switchMode = () => {
    setMode(mode === 'logIn' ? 'signUp' : 'logIn');
    setMessage('');
    setEmailNote(null);
    setCheckedEmail(null);
  };

  const handleSubmit = async () => {
    if (busy) return;
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    // The password is sent exactly as typed: spaces can be part of it.
    const problem = formProblem(mode, trimmedName, trimmedEmail, password);
    if (problem !== null) {
      setMessage(problem);
      Keyboard.dismiss(); // so the message is not hidden behind the keyboard
      return;
    }
    if (mode === 'signUp' && checkedEmail !== trimmedEmail) {
      const note = checkEmail(trimmedEmail);
      if (note !== null) {
        setEmailNote(note);
        // A second tap may proceed even without choosing Keep mine.
        setCheckedEmail(trimmedEmail);
        Keyboard.dismiss();
        return;
      }
    }
    setEmailNote(null);
    setBusy(true);
    // On success the root layout sees the session change and opens the app.
    const refusal =
      mode === 'logIn'
        ? await session.signIn(trimmedEmail, password)
        : await session.signUp(trimmedName, trimmedEmail, password);
    setBusy(false);
    if (refusal !== null) {
      setMessage(mode === 'logIn' ? loginRefusalMessage(refusal) : refusal);
      Keyboard.dismiss();
    }
  };

  const notice = noticeRead ? null : session.notice;
  // The whole card, button included, moves above the keyboard (#260).
  const { scrollRef, onLayout, onScroll, onFormLayout } = useKeepAboveKeyboard();

  return (
    <ScrollView
      ref={scrollRef}
      onLayout={onLayout}
      onScroll={onScroll}
      scrollEventThrottle={16}
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
    >
      <View testID="login-intro" style={[styles.column, styles.intro]}>
        {/* The app icon, so the logo is seen in the app and not only on the home screen. */}
        <Image
          source={require('../../assets/images/icon.png')}
          accessibilityLabel="Crunch Week logo"
          accessibilityRole="image"
          style={styles.logo}
        />
        <Text style={styles.brand}>CRUNCH WEEK</Text>
        <Text style={styles.title}>{wording.title}</Text>
        <Text style={styles.subtitle}>Your semester, all in one place.</Text>
      </View>

      {notice ? (
        <Text testID="login-notice" accessibilityLiveRegion="polite" style={[styles.message, styles.column, styles.centered]}>
          {notice}
        </Text>
      ) : null}

      <View testID="login-card" onLayout={onFormLayout} style={[styles.column, styles.card]}>
        {/* At the top of the form, above every field: the field being typed in always
            stays above the keyboard, so the message does too (issue #157). */}
        {message ? (
          <Text testID="login-message" accessibilityLiveRegion="polite" style={styles.error}>
            {message}
          </Text>
        ) : null}

        {mode === 'signUp' ? (
          <View style={styles.field}>
            <Text style={styles.label}>Your name</Text>
            <TextInput
              testID="login-name"
              accessibilityLabel="Your name"
              style={styles.input}
              placeholder="Sam Student"
              placeholderTextColor={theme.faint}
              autoCapitalize="words"
              autoComplete="name"
              value={name}
              onChangeText={edit(setName)}
            />
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Email address</Text>
          <TextInput
            testID="login-email"
            accessibilityLabel="Email address"
            style={styles.input}
            placeholder="you@school.edu"
            placeholderTextColor={theme.faint}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            value={email}
            onChangeText={(value) => {
              edit(setEmail)(value);
              setEmailNote(null);
              setCheckedEmail(null);
            }}
          />
          {mode === 'signUp' && emailNote !== null && (
            <View testID="login-email-note" accessibilityLiveRegion="polite">
              <Text style={styles.message}>
                {emailNote.kind === 'suggestion'
                  ? `Did you mean ${email.trim().split('@')[0]}@${emailNote.domain}?`
                  : `Check the end of your email: '.${emailNote.ending}' isn't a common ending.`}
              </Text>
              <View style={styles.emailChoices}>
                {emailNote.kind === 'suggestion' && (
                  <Pressable accessibilityRole="button" style={styles.emailChoice} onPress={() => {
                    setEmail(`${email.trim().split('@')[0]}@${emailNote.domain}`);
                    setEmailNote(null);
                    setCheckedEmail(null);
                  }}>
                    <Text style={styles.emailChoiceText}>Use {emailNote.domain}</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" style={styles.emailChoice} onPress={() => setEmailNote(null)}>
                  <Text style={styles.emailChoiceText}>Keep mine</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <View style={styles.passwordRow}>
            <TextInput
              testID="login-password"
              accessibilityLabel="Password"
              style={[styles.input, styles.passwordInput]}
              placeholder={mode === 'signUp' ? 'At least 8 characters' : 'Enter your password'}
              placeholderTextColor={theme.faint}
              secureTextEntry={!passwordVisible}
              autoCapitalize="none"
              autoComplete={mode === 'signUp' ? 'new-password' : 'password'}
              value={password}
              onChangeText={edit(setPassword)}
            />
            {/* Keep the password hidden by default; this control only changes visibility. */}
            <Pressable
              testID="toggle-password-visibility"
              accessibilityRole="button"
              accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
              onPress={() => setPasswordVisible((visible) => !visible)}
              style={styles.visibilityButton}
            >
              <Text style={styles.visibilityText}>{passwordVisible ? 'Hide' : 'Show'}</Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          testID="login-submit"
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={handleSubmit}
          style={[styles.button, busy && styles.buttonBusy]}
        >
          <BusyLabel busy={busy} label={wording.submit} busyLabel={wording.busy} style={styles.buttonText} />
        </Pressable>

        <Pressable
          testID="switch-mode"
          accessibilityRole="button"
          onPress={switchMode}
          style={styles.switchButton}
        >
          <Text style={styles.visibilityText}>{wording.switchTo}</Text>
        </Pressable>
      </View>

      {session.checksPasswords ? null : (
        <Text testID="login-note" style={[styles.column, styles.note]}>
          Sample data: any email and password open the app on this device.
        </Text>
      )}
    </ScrollView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  screen: { flex: 1, backgroundColor: theme.bg },
  // #367: one centered block, header over card over link, in the middle of the
  // screen. Each part is a direct child of the scroll content (the card's
  // position keeps its field above the keyboard, #157), sharing one column
  // that stops at 420 wide on a tablet or the web.
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.space.lg,
    gap: theme.space.lg,
  },
  column: { width: '100%', maxWidth: 420 },
  centered: { textAlign: 'center' },
  intro: { alignItems: 'center', gap: 4 },
  logo: { width: 64, height: 64, borderRadius: 14, marginBottom: theme.space.sm },
  brand: { color: theme.accent, fontSize: 18, fontWeight: '800', letterSpacing: 2, textAlign: 'center' },
  title: { color: theme.ink, fontSize: 28, fontWeight: '700', textAlign: 'center' },
  subtitle: { color: theme.muted, fontSize: 14, textAlign: 'center' },
  card: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    padding: theme.space.lg,
    gap: theme.space.md,
  },
  field: { gap: theme.space.sm },
  emailChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.md },
  emailChoice: { minHeight: 44, justifyContent: 'center' },
  emailChoiceText: { color: theme.accent, fontWeight: '700', fontSize: 14 },
  label: { color: theme.ink, fontSize: 14, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    color: theme.ink,
    backgroundColor: theme.surface,
    paddingHorizontal: theme.space.md,
    // A fixed height, not one made of padding, so iOS centers the text itself.
    // A padding-made height sometimes drew the email placeholder low and cut off.
    height: 48,
    paddingVertical: 0,
    fontSize: 16,
  },
  passwordRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  passwordInput: { flex: 1 },
  visibilityButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: theme.space.sm,
    borderRadius: theme.radius,
  },
  visibilityText: { color: theme.accent, fontWeight: '700', fontSize: 14 },
  button: {
    backgroundColor: theme.accent,
    borderRadius: theme.radius,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: theme.surface, fontSize: 15, fontWeight: '700' },
  switchButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  message: { color: theme.accent, fontSize: 13, lineHeight: 19 },
  error: { color: theme.heavy, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  note: { color: theme.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
