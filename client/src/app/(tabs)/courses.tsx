import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptySemesterScreen } from '../../components/EmptyState';
import { BusyBars } from '../../components/Busy';
import { CalendarLinkCard } from '../../components/CalendarLinkCard';
import { CourseCards } from '../../components/CourseCards';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SampleBanner } from '../../components/SampleBanner';
import { SpikeNotice } from '../../components/SpikeNotice';
import { capacityByWeek } from '../../lib/capacity';
import { SyllabusReminder } from '../../components/SyllabusReminder';
import { confirmAction } from '../../lib/confirm';
import { busyCourseCount, courseSpikes, LOOKAHEAD_WEEKS, upcomingSpikes } from '../../lib/difficulty';
import { useSemester } from '../../state/semester-store';
import { Theme, useStyles, useTheme } from '../../theme';
import { weeksIn } from '../../lib/types';

/** A section's name with its symbol, and an optional line under it. */
function SectionTitle({
  icon,
  title,
  note,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  note?: string;
}) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.section}>
      <View style={styles.sectionRow}>
        <Ionicons name={icon} size={16} color={theme.accent} />
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
      </View>
      {note !== undefined && <Text style={styles.sectionNote}>{note}</Text>}
    </View>
  );
}

/**
 * Screen 3: Courses.
 *
 * The courses themselves come first: one card each, with its name and the
 * shape of that course's semester. Then the heads-up notices for the next few
 * weeks, and the reminder to keep each syllabus current. None of it needs
 * acting on every day, so it lives here instead of crowding Forecast
 * (Option A, #96).
 */
export default function CoursesScreen() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { semester, fromServer, removeCourse } = useSemester();
  const [removeProblem, setRemoveProblem] = useState<string | null>(null);
  /** The code of the course being removed, while the server takes it out (#308). */
  const [removing, setRemoving] = useState<string | null>(null);
  if (semester.courses.length === 0) {
    return <EmptySemesterScreen title="Courses" example="courses"
      headline="All your courses in one place"
      message="Courses shows each class with its assignments and its busiest week." />;
  }

  const summaries = courseSpikes(semester);
  const notices = upcomingSpikes(summaries, semester.currentWeek);
  const busyCourses = busyCourseCount(notices);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <ScreenHeader
          eyebrow={`${semester.courses.length} ${semester.courses.length === 1 ? 'course' : 'courses'} · ${semester.label}`}
          title="Courses"
          week={semester.currentWeek}
          weeks={weeksIn(semester)}
          right={
            <View style={styles.headerButtons}>
              {/* Usability test 2: one assignment no longer has to go through the syllabus screen. */}
              <Pressable
                testID="go-to-add-assignment"
                accessibilityRole="button"
                accessibilityLabel="Add an assignment"
                hitSlop={8}
                onPress={() => router.push('/add-assignment')}
                style={styles.add}
              >
                <Ionicons name="add" size={18} color={theme.onAccent} />
                <Text style={styles.addText}>Assignment</Text>
              </Pressable>
              <Pressable
                testID="go-to-syllabus"
                accessibilityRole="button"
                accessibilityLabel="Add a syllabus"
                hitSlop={8}
                onPress={() => router.push('/syllabus')}
                style={styles.add}
              >
                <Ionicons name="add" size={18} color={theme.onAccent} />
                <Text style={styles.addText}>Syllabus</Text>
              </Pressable>
            </View>
          }
        />

        <SampleBanner />

        <SectionTitle icon="school" title="Your courses" note="Bars show each course's hours by week" />
        {process.env.EXPO_PUBLIC_USE_FIXTURE !== '1' && (
          <Pressable accessibilityRole="button" onPress={() => router.push('/add-course')} style={styles.add}>
            <Text style={styles.addText}>Add a course</Text>
          </Pressable>
        )}
        <CourseCards
          semester={semester}
          summaries={summaries}
          onRemove={(course) => {
            const count = semester.tasks.filter((t) => t.courseId === course.id).length;
            confirmAction({
              title: `Remove ${course.code}?`,
              message: `This takes it and its ${count} ${count === 1 ? 'assignment' : 'assignments'} out of your semester. You can add the course again later, but not its assignments.`,
              confirmText: 'Remove',
              onConfirm: () => {
                setRemoveProblem(null);
                setRemoving(course.code);
                removeCourse(course.id)
                  .catch((error: Error) =>
                    setRemoveProblem(`Could not remove ${course.code}. ${error.message}`)
                  )
                  .finally(() => setRemoving(null));
              },
            });
          }}
        />
        {removing !== null && (
          <View style={styles.removing}>
            <BusyBars size="small" testID="course-removing" color={theme.muted} />
            <Text accessibilityRole="status" style={styles.removingText}>Removing {removing}…</Text>
          </View>
        )}
        {removeProblem !== null && (
          <Text accessibilityRole="alert" style={styles.problem}>
            {removeProblem}
          </Text>
        )}

        {notices.length > 0 && (
          <>
            <SectionTitle
              icon="notifications"
              title="Heads up"
              note={`${busyCourses} ${busyCourses === 1 ? 'course gets' : 'courses get'} busy in the next ${LOOKAHEAD_WEEKS} weeks`}
            />
            <SpikeNotice notices={notices} capacity={capacityByWeek(semester)} />
          </>
        )}

        {/* US-48: the link is saved on the server, so sample data on the device has none. */}
        {fromServer && <CalendarLinkCard />}

        <SyllabusReminder />

      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: theme.space.md, gap: theme.space.md, paddingBottom: theme.space.xl },
  problem: { color: theme.heavy, fontSize: 13 },
  removing: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  removingText: { color: theme.muted, fontSize: 13 },
  add: {
      ...theme.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.accent,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addText: { color: theme.onAccent, fontWeight: '800', fontSize: 13 },
  headerButtons: { flexDirection: 'row', gap: 6 },
  section: { gap: 2, marginTop: theme.space.sm },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: theme.ink },
  sectionNote: { fontSize: 12, color: theme.muted },
});
