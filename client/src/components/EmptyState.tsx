import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles } from '../theme';
import { LogOutButton } from './LogOutButton';
import { ScreenHeader } from './ScreenHeader';
import { HelpButton } from './HelpButton';
import { BusyLabel } from './Busy';
/** A short explanation and the actions that make this screen useful next. */
export function EmptyState({ title, message, children }: {
  title: string;
  message: string;
  children?: React.ReactNode;
}) {
  const styles = useStyles(makeStyles);
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    <Text style={styles.message}>{message}</Text>
    {children}
  </View>;
}

export function EmptyAction({ label, onPress, busy = false, busyLabel }: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  /** Words to show with moving bars while busy (#308). Without them the button only waits. */
  busyLabel?: string;
}) {
  const styles = useStyles(makeStyles);
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }}
    disabled={busy} onPress={onPress} style={styles.button}>
    <BusyLabel busy={busy && busyLabel !== undefined} label={label} busyLabel={busyLabel ?? label} style={styles.buttonText} />
  </Pressable>;
}

/** All empty tabs use the same pending request and error from the shared semester. */
export function EmptySemesterScreen({ title, message }: { title: string; message: string }) {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { semester, canLoadSample, loadSample, loadingSample, sampleError } = useSemester();
  return <SafeAreaView edges={['top']} style={styles.screen}>
    <ScrollView contentContainerStyle={styles.page}>
    <ScreenHeader title={title} eyebrow={semester.label} right={<><HelpButton /><LogOutButton /></>} />
      <EmptyState title="No courses yet" message={message}>
        {process.env.EXPO_PUBLIC_USE_FIXTURE !== '1' && (
          <>
            <EmptyAction
              label="Link Moodle calendar"
              busy={loadingSample}
              onPress={() => router.push('/calendar-link')}
            />
            <EmptyAction
              label="Add a syllabus"
              busy={loadingSample}
              onPress={() => router.push('/syllabus')}
            />
            <EmptyAction
              label="Add a course"
              busy={loadingSample}
              onPress={() => router.push('/add-course')}
            />
          </>
        )}
        {canLoadSample && <EmptyAction
          label="Try a sample semester" busyLabel="Loading sample semester"
          busy={loadingSample} onPress={() => { void loadSample(); }} />}
        {sampleError !== null && <Text accessibilityRole="alert" style={styles.message}>{sampleError}</Text>}
      </EmptyState>
         {/* #251: a new student can pick Light or Dark before adding anything. */}
        


    </ScrollView>
  </SafeAreaView>;
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  page: { padding: theme.space.lg, gap: theme.space.lg },
  card: { backgroundColor: theme.surface, padding: theme.space.lg, borderRadius: theme.radius, gap: theme.space.md },
  title: { fontSize: 20, fontWeight: '700', color: theme.ink },
  message: { fontSize: 16, lineHeight: 24, color: theme.muted },
  button: { backgroundColor: theme.accent, padding: theme.space.md, borderRadius: theme.radius, minHeight: 48, justifyContent: 'center' },
  buttonText: { color: theme.surface, fontWeight: '600', fontSize: 16 },
});
