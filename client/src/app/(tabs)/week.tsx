import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EmptySemesterScreen } from '../../components/EmptyState';
import { CompletedTasks } from '../../components/CompletedTasks';
import { Figure } from '../../components/Figure';
import { HoursReview } from '../../components/HoursReview';
import { LoadPill } from '../../components/LoadPill';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SampleBanner } from '../../components/SampleBanner';
import { SectionHeader } from '../../components/SectionHeader';
import { SummaryRow } from '../../components/SummaryRow';
import { TaskRow } from '../../components/TaskRow';
import { capacityByWeek } from '../../lib/capacity';
import { groupThisWeek, startsNow } from '../../lib/tasks';
import { Task, weeksIn, afterSemester } from '../../lib/types';
import { formatHourCount, hoursInWeek, weeklyLoad, wholeHours } from '../../lib/workload';
import { useSemester } from '../../state/semester-store';
import { Theme, useStyles, useTheme } from '../../theme';

/**
 * Screen 2: This week.
 *
 * What is in front of you, most urgent first, and the completion tap.
 * Marking something done takes its hours out of the forecast, so the wall
 * on screen 1 gets shorter. That is the reward: not a streak, the actual
 * work getting smaller.
 *
 * US-23: ticking a task done asks how long it took (HoursReview), so the
 * student's hours are stored as a review for other students' estimates.
 *
 * US-45: the ticked task stays where it was, marked done with Undo, and the
 * hours question sits directly under it. It moves to Completed only once the
 * question is saved and closed, or skipped.
 */
export default function WeekScreen() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const router = useRouter();
  const { semester, toggleDone, saveTask } = useSemester();
  /** The task just ticked done, so we can ask how long it took (US-23). */
  const [justDone, setJustDone] = useState<Task | null>(null);
  const [savingDone, setSavingDone] = useState<string | null>(null);
  const [doneProblem, setDoneProblem] = useState<string | null>(null);
  

  if (semester.courses.length === 0) {
    return <EmptySemesterScreen title="This week" example="week"
      headline="Know what to start first"
      message="This week lists your work in the order to start it, with the hours each one takes." />;
  }

  /** The task just ticked, while it is still done (Undo clears justDone). */
  const keptJustDone = semester.tasks.find((task) => task.done && task.id === justDone?.id);
  const isJustDone = (task: Task) => task.id === keptJustDone?.id;
  // The store already counts it as done, so the figures and the forecast
  // change straight away. Only its row stays put until the card is closed.
  const itemsLeft = groupThisWeek(semester).reduce((count, group) => count + group.tasks.length, 0);
  const groups = groupThisWeek({
    ...semester,
    tasks: semester.tasks.map((t) => (isJustDone(t) ? { ...t, done: false } : t)),
  });
  const changeDone = async (taskId: string) => {
    const task = semester.tasks.find((t) => t.id === taskId);
    if (!task) return;
    setSavingDone(taskId);
    setDoneProblem(null);
    try {
      await toggleDone(taskId);
      setJustDone((current) => task.done ? (current?.id === taskId ? null : current) : task);
    } catch (error) {
      setDoneProblem(`Could not save, so nothing has changed. ${(error as Error).message}`);
    } finally {
      setSavingDone((current) => current === taskId ? null : current);
    }
  };
  const thisWeekHours = hoursInWeek(weeklyLoad(semester.tasks, weeksIn(semester)), semester.currentWeek);
  // #148: this week's own hours, if the student set some, or the hours a week.
  const thisWeekCapacity = capacityByWeek(semester)(semester.currentWeek);
  // Work due after next week is available on the upcoming assignments screen.
  const later = semester.tasks.filter(
    (t) => !t.done && t.dueWeek > semester.currentWeek + 1
  ).length;
  const courseCode = (id: string) =>
    semester.courses.find((c) => c.id === id)?.code ?? '';

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenHeader
          eyebrow={semester.label}
          title="This week"
          week={semester.currentWeek}
          weeks={weeksIn(semester)}
          right={<LoadPill hours={thisWeekHours} capacity={thisWeekCapacity} />}
        />

        <SampleBanner />

        <View style={styles.figures}>
          <Figure
            testID="week-hours"
            label="Work this week"
            value={String(wholeHours(thisWeekHours))}
            unit={`/ ${thisWeekCapacity} hrs`}
            accessibilityLabel={`${wholeHours(thisWeekHours)} of your ${formatHourCount(thisWeekCapacity)} set aside outside class for work this week`}
          />
          <Figure
            testID="items-left"
            label="Left to do"
            value={String(itemsLeft)}
            unit={itemsLeft === 1 ? 'item' : 'items'}
            align="right"
            accessibilityLabel={`${itemsLeft} items left to do`}
          />
        </View>

        {doneProblem !== null && <Text accessibilityLiveRegion="polite" style={styles.problem}>{doneProblem}</Text>}

        {groups.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Nothing left. Genuinely nothing.</Text>
          </View>
        ) : (
          groups.map((group) => (
            <View key={group.key} style={styles.group}>
              <SectionHeader label={group.label} warn={group.key === 'overdue'} />
              {group.tasks.map((task) => {
                const overdue = task.dueWeek < semester.currentWeek;
                const marked = isJustDone(task);

                return (
                  <React.Fragment key={task.id}>
                    <TaskRow
                      task={task}
                      courseCode={courseCode(task.courseId)}
                      overdueSince={overdue ? task.dueWeek : null}
                      startNow={!afterSemester(task, semester) && startsNow(task, semester.currentWeek, semester.weeklyCapacity)}
                      afterSemester={afterSemester(task, semester)}
                      onDone={() => { void changeDone(task.id); }}
                      onEstimate={(hours) => saveTask(task.id, { estimatedHours: hours })}
                      onOpen={() => router.push({ pathname: '/task/[id]', params: { id: task.id } })}
                      markedDone={marked}
                      onUndo={() => { void changeDone(task.id); }}
                      savingDone={savingDone === task.id}
                    />
                    {marked && (
                      <HoursReview task={task} onClose={() => setJustDone(null)} />
                    )}
                  </React.Fragment>
                );
              })}
            </View>
          ))
        )}

        <CompletedTasks
          tasks={semester.tasks.filter((t) => t.done && !isJustDone(t))}
          courseCode={courseCode}
          onUndo={(taskId) => { void changeDone(taskId); }}
        />

        {later > 0 && (
          <View style={styles.laterCard}>
            <SummaryRow
              testID="later-row"
              icon="calendar"
              tint={theme.accent}
              title="Later this semester"
              detail={`${later} ${later === 1 ? 'assignment' : 'assignments'} after next week`}
              onPress={() => router.push('/upcoming')}
            />
          </View>
        )}

        {semester.courses.length > 0 && (
          <View style={styles.laterCard}>
            <SummaryRow
              testID="add-assignment-row"
              icon="add-circle"
              tint={theme.accent}
              title="Add an assignment"
              detail="One at a time, for any of your courses"
              onPress={() => router.push('/add-assignment')}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: theme.space.md, gap: theme.space.md, paddingBottom: theme.space.xl },
  figures: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.rule,
    padding: theme.space.md,
  },
  problem: { fontSize: 13, color: theme.heavy },
  group: { gap: theme.space.sm },
  empty: {
    backgroundColor: theme.accentSoft,
    borderRadius: 14,
    padding: theme.space.lg,
    alignItems: 'center',
  },
  emptyText: { color: theme.accent, fontWeight: '600' },
  laterCard: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.rule,
  },
});
