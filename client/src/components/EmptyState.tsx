import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles } from '../theme';
import { ScreenHeader } from './ScreenHeader';
import { BusyLabel } from './Busy';
import { ChoiceTile } from './ChoiceTile';
import { CoursesSketch, WeekSketch } from './EmptySketches';
import { ForecastSketch } from './ForecastSketch';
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

/** Which example picture an empty tab shows (#316). */
export type EmptyExample = 'forecast' | 'week' | 'courses';

const EXAMPLES: Record<EmptyExample, () => React.ReactElement> = {
  forecast: () => <ForecastSketch example />,
  week: () => <WeekSketch />,
  courses: () => <CoursesSketch />,
};

/**
 * All empty tabs use the same pending request and error from the shared semester.
 *
 * #316: each shows what it is for (an example picture, its own headline and
 * one sentence) and the ways to start as the welcome's tiles (#307), the
 * fastest first: Link Moodle calendar, Add a course, Add a syllabus, Try a
 * sample semester. Add a syllabus with no course starts with the course
 * (#356), so it never dead-ends.
 */
export function EmptySemesterScreen({ title, headline, message, example }: {
  title: string;
  headline: string;
  message: string;
  example: EmptyExample;
}) {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { semester, canLoadSample, loadSample, loadingSample, sampleError } = useSemester();
  const Example = EXAMPLES[example];
  return <SafeAreaView edges={['top']} style={styles.screen}>
    <ScrollView contentContainerStyle={styles.page}>
      <ScreenHeader title={title} eyebrow={semester.label} />
      <View style={styles.intro}>
        <Example />
        <Text accessibilityRole="header" style={styles.headline}>{headline}</Text>
        <Text style={styles.message}>{message}</Text>
        {process.env.EXPO_PUBLIC_USE_FIXTURE !== '1' && (
          <>
            <ChoiceTile
              testID="empty-link-calendar"
              featured
              tag="Fastest"
              icon="calendar-outline"
              title="Link Moodle calendar"
              line="Every course and due date comes in for you."
              disabled={loadingSample}
              onPress={() => router.push('/calendar-link')}
            />
            <ChoiceTile
              testID="empty-add-course"
              icon="add"
              title="Add a course"
              line="Start with the course code"
              disabled={loadingSample}
              onPress={() => router.push('/add-course')}
            />
            <ChoiceTile
              testID="empty-add-syllabus"
              icon="document-text-outline"
              title="Add a syllabus"
              line="A PDF or pasted text for one course"
              disabled={loadingSample}
              onPress={() => router.push('/syllabus')}
            />
          </>
        )}
        {canLoadSample && <ChoiceTile
          testID="empty-try-sample"
          icon="sparkles-outline"
          title="Try a sample semester"
          busyTitle="Loading sample semester"
          line="Look around first. Clear it any time."
          busy={loadingSample}
          onPress={() => { void loadSample(); }} />}
        {sampleError !== null && <Text accessibilityRole="alert" style={styles.problem}>{sampleError}</Text>}
      </View>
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
  // #316: the same card as the welcome steps (#307).
  intro: { backgroundColor: theme.surface, padding: theme.space.lg, borderRadius: 16, gap: theme.space.md },
  headline: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: theme.ink },
  problem: { fontSize: 13, fontWeight: '600', color: theme.heavy },
});
