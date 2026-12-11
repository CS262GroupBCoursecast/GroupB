import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryTile } from '../components/CategoryTile';
import { SectionHeader } from '../components/SectionHeader';
import { categoryOf } from '../lib/categories';
import { groupUpcoming } from '../lib/tasks';
import { hoursLabel } from '../lib/workload';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles, useTheme } from '../theme';

export default function UpcomingScreen() {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { semester } = useSemester();
  const groups = groupUpcoming(semester);

  const courseCode = (id: string) =>
    semester.courses.find((course) => course.id === id)?.code ?? '';

  return (
    <SafeAreaView edges={['bottom']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          See assignments due after next week, grouped by week.
        </Text>

        {groups.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              No upcoming assignments after next week.
            </Text>
          </View>
        ) : (
          groups.map((group) => (
            <View
              key={group.week}
              testID={`upcoming-week-${group.week}`}
              style={styles.group}
            >
              <SectionHeader label={`Week ${group.week}`} />

              {group.tasks.map((task) => (
                <Pressable
                  key={task.id}
                  testID={`upcoming-task-${task.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${task.title}, ${courseCode(task.courseId)}`}
                  accessibilityHint="Opens assignment details"
                  style={styles.row}
                  onPress={() =>
                    router.push({
                      pathname: '/task/[id]',
                      params: { id: task.id },
                    })
                  }
                >
                  <CategoryTile category={categoryOf(task)} />

                  <View style={styles.main}>
                    <Text style={styles.title}>{task.title}</Text>

                    <Text style={styles.meta}>
                      {courseCode(task.courseId)}
                      {' · '}
                      {task.estimatedHours === null
                        ? 'No estimate yet'
                        : hoursLabel(task.estimatedHours)}
                    </Text>
                  </View>

                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={theme.faint}
                  />
                </Pressable>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  screen: {
    flex: 1,
    backgroundColor: theme.bg,
  },
  content: {
    padding: theme.space.md,
    gap: theme.space.md,
    paddingBottom: theme.space.xl,
  },
  intro: {
    fontSize: 14,
    color: theme.muted,
  },
  group: {
    gap: theme.space.sm,
  },
  row: {
    ...theme.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.sm,
    padding: theme.space.sm,
    backgroundColor: theme.surface,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.rule,
  },
  main: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.ink,
  },
  meta: {
    fontSize: 12,
    color: theme.muted,
  },
  empty: {
    padding: theme.space.lg,
    backgroundColor: theme.accentSoft,
    borderRadius: theme.radius,
  },
  emptyText: {
    color: theme.accent,
    fontWeight: '600',
    textAlign: 'center',
  },
});
