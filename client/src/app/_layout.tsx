import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { semester as fixture } from '../data/semester';
import { localAuth } from '../lib/auth';
import { serverAuth } from '../lib/auth-client';
import { showRemindersWhileOpen } from '../lib/notifications';
import { StartReminders } from '../components/StartReminders';
import { SemesterProvider } from '../state/semester-store';
import { SessionProvider, useSession } from '../state/session';
import { useTheme } from '../theme';
import { AppearanceProvider } from '../state/appearance'; 
 
/**
 * Set EXPO_PUBLIC_USE_FIXTURE=1 (for example in client/.env.local) to run on
 * the hard-coded semester instead of the server. It is a manual switch: when
 * it is off and the server is down, the app says so instead of pretending.
 */
const USE_FIXTURE = process.env.EXPO_PUBLIC_USE_FIXTURE === '1';

// Keep the splash screen up while the app looks for a saved session, so a
// student who is still signed in never sees Log in flash past (Expo Router's
// authentication guide).
SplashScreen.preventAutoHideAsync();

// #250: a start reminder that arrives while the app is open still shows.
showRemindersWhileOpen();

/** Hides the splash screen once the app knows whether anyone is signed in. */
function SplashScreenController() {
  const { checking } = useSession();
  useEffect(() => {
    if (!checking) SplashScreen.hide();
  }, [checking]);
  return null;
}

/**
 * Log in is the front door. Until the student signs in, only the Log in
 * screen exists; after, only the app does, and Stack.Protected sends them to
 * whichever side is open. The semester loads only after signing in, so a
 * server that is down never hides the Log in screen.
 */
function RootNavigator() {
  const theme = useTheme();
  const { signedIn } = useSession();

  const stack = (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.bg },
        headerTintColor: theme.ink,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.bg },
      }}
    >
      <Stack.Protected guard={signedIn}>
        {/* The tabs draw their own headers, so the stack's is hidden there. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="add-course" options={{ title: 'Add a course', headerBackTitle: 'Back' }} />
        {/* The back button says Back, not the name of the screen before it, which was "(tabs)" (issue #163). */}
        <Stack.Screen name="syllabus" options={{ title: 'Add a Syllabus', headerBackTitle: 'Back' }} />
        <Stack.Screen name="add-assignment" options={{ title: 'Add an assignment', headerBackTitle: 'Back' }} />
        <Stack.Screen name="task/[id]" options={{ title: 'Assignment', headerBackTitle: 'Back' }} />
        <Stack.Screen name="upcoming" options={{ title: 'Upcoming assignments', headerBackTitle: 'Back' }} />
        <Stack.Screen name="calendar" options={{ title: 'Moodle calendar', headerBackTitle: 'Back' }} />
        <Stack.Screen name="calendar-link" options={{ title: 'Link Moodle calendar', headerBackTitle: 'Back' }} />
        {/* US-47: the welcome draws its own Skip, so it needs no header. */}
        <Stack.Screen name="settings" options={{ title: 'Settings', headerBackTitle: 'Back' }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, presentation: 'modal' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );

  if (!signedIn) return stack;
  return (
    <SemesterProvider initial={USE_FIXTURE ? fixture : undefined}>
      {/* #250: the phone's reminders for when to start big assignments. */}
      <StartReminders />
      {stack}
    </SemesterProvider>
  );
}

export default function RootLayout() {
  return (
    // #251: outside the session, so Log in follows the choice too.
    <AppearanceProvider>                                        
      <SessionProvider auth={USE_FIXTURE ? localAuth : serverAuth()}>
        <SplashScreenController />
        {/* #251: dark clock and battery on light, light ones on dark. */}
        <StatusBar style="auto" />
        <RootNavigator />
      </SessionProvider>
    </AppearanceProvider>                                        
  );
}
