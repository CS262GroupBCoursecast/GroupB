import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckinCard } from '../../components/CheckinCard';
import { ReminderCard } from '../../components/ReminderCard';
import { EmptySemesterScreen } from '../../components/EmptyState';
import { LoadPill } from '../../components/LoadPill';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SampleBanner } from '../../components/SampleBanner';
import { SummaryRow } from '../../components/SummaryRow';
import { WallCard } from '../../components/WallCard';
import { WeekDetail } from '../../components/WeekDetail';
import { WeekHoursEditor } from '../../components/WeekHoursEditor';
import { WeekFigures } from '../../components/WeekFigures';
import { WeekStrip } from '../../components/WeekStrip';
import {
  CalendarChanges,
  CheckinQuestion,
  fetchCalendarChanges,
  fetchCalendarLinkStatus,
  fetchCheckinQuestion,
  fetchReminder,
  Reminder,
} from '../../lib/api';
import { capacityByWeek, ownWeekHours } from '../../lib/capacity';
import { busyCourseCount, courseSpikes, LOOKAHEAD_WEEKS, upcomingSpikes } from '../../lib/difficulty';
import {
  assignmentsInWeek,
  crunchPeriodAt,
  hoursInWeek,
  nextWall,
  recommendStart,
  weeklyLoad,
} from '../../lib/workload';
import { useSemester } from '../../state/semester-store';
import { Theme, useStyles, useTheme } from '../../theme';
import { courseLabel } from '../../lib/course-label';
import { weeksIn } from '../../lib/types';
import { weekBarHintStorage } from '../../lib/week-bar-hint';

/** "2 changes and 1 new event", for the Moodle calendar row. */
function calendarSummary({ changes, newEvents }: CalendarChanges): string {
  const parts: string[] = [];
  if (changes.length > 0) parts.push(`${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`);
  if (newEvents > 0) parts.push(`${newEvents} new ${newEvents === 1 ? 'event' : 'events'}`);
  return `${parts.join(' and ')} to review`;
}

/**
 * Screen 1: Forecast.
 *
 * One focus (Option A, #96): this week's hours, the fifteen weeks with the
 * ones that do not fit marked, and the one thing to act on. The notices and
 * the courses are one tap away on the Courses tab, and a week's assignments
 * open when its bar is tapped.
 */
export default function SemesterScreen() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const router = useRouter();
  const { semester, setWeeklyCapacity, setWeekHours, fromServer, replaceTasks } = useSemester();
  // #155: the one check-in question, if the server has one to ask.
  const [question, setQuestion] = useState<CheckinQuestion | null>(null);

  // Ask the server once, and again when the student's courses change (a new
  // account loading the sample semester). With sample data (tests, the fixture
  // switch) there is no server, so no question. A failure only hides the card.
  const courseCount = semester.courses.length;
  useEffect(() => {
    if (!fromServer || courseCount === 0) return;
    let cancelled = false;
    fetchCheckinQuestion()
      .then((q) => {
        if (!cancelled) setQuestion(q);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fromServer, courseCount]);
  // #156: a reminder, if the server's limits allow one now. Asked for once
  // when Forecast opens, like the check-in question; the server records the
  // one it gives, so asking again would use up the day's limit. A failure
  // only hides the card.
  const [reminder, setReminder] = useState<Reminder | null>(null);
  // US-50 (#166): the Moodle calendar, checked again in the background when
  // Forecast opens. A row appears only when something changed or is new, or
  // when the saved link stopped working. With no link saved, nothing shows.
  const [calendar, setCalendar] = useState<CalendarChanges | null>(null);
  const [calendarProblem, setCalendarProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!fromServer || courseCount === 0) return;
    let cancelled = false;
    async function checkCalendar() {
      let status;
      try {
        status = await fetchCalendarLinkStatus();
      } catch {
        return;
      }
      if (cancelled) return;
      if (!status.saved) {
        setCalendar(null);
        setCalendarProblem(null);
        return;
      }
      try {
        const found = await fetchCalendarChanges();
        if (!cancelled) {
          setCalendar(found);
          setCalendarProblem(null);
        }
      } catch (error) {
        if (!cancelled) setCalendarProblem((error as Error).message);
      }
    }
    void checkCalendar();
    return () => {
      cancelled = true;
    };
  }, [fromServer, courseCount]);
  useEffect(() => {
    if (!fromServer || courseCount === 0) return;
    let cancelled = false;
    fetchReminder()
      .then((r) => {
        if (!cancelled) setReminder(r);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [fromServer, courseCount]);
  // No week is open until a bar is tapped, so the screen starts uncluttered.
  const [openWeek, setOpenWeek] = useState<number | null>(null);
  // #354: until the student first opens a week, a line under the chart says
  // the bars can be tapped. Opening one week is enough; it stays gone after.
  const [barHint, setBarHint] = useState(() => !weekBarHintStorage.opened());
  const forecastScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const chartY = useRef(0);
  const showChart = () => {
    Keyboard.dismiss();
    forecastScroll.current?.scrollTo({ y: chartY.current, animated: true });
  };

  if (semester.courses.length === 0) {
    return <EmptySemesterScreen title="Forecast" example="forecast"
      headline="See your heavy weeks coming"
      message="Forecast adds up the hours each week needs and shows which weeks need more than you set aside." />;
  }

  const loads = weeklyLoad(semester.tasks, weeksIn(semester));
  const thisWeekHours = hoursInWeek(loads, semester.currentWeek);
  // #148: a week the student gave its own hours uses them; the rest use the hours a week.
  const capacityOf = capacityByWeek(semester);
  const thisWeekCapacity = capacityOf(semester.currentWeek);
  const wall = nextWall(loads, capacityOf, semester.currentWeek);
  const period = wall && crunchPeriodAt(loads, capacityOf, wall.week);
  const recommendation =
    wall && recommendStart(semester.tasks, wall.week, capacityOf(wall.week), weeksIn(semester));
  // Which class the recommended assignment is for: "Midterm 1" alone could be any course.
  const courseLabelFor = (courseId: string | undefined) => {
    const course = semester.courses.find((c) => c.id === courseId);
    return course ? courseLabel(course) : undefined;
  };
  const spikeSummaries = courseSpikes(semester);
  const notices = upcomingSpikes(spikeSummaries, semester.currentWeek);
  const busyCourses = busyCourseCount(notices);
  // The course whose single heaviest week is heaviest, for the Course spikes row.
  const heaviest = spikeSummaries
    .filter((s) => s.peakWeek !== null)
    .reduce<(typeof spikeSummaries)[number] | null>(
      (top, s) => (top === null || s.peakHours > top.peakHours ? s : top),
      null
    );

  // Tapping the open week's bar again closes it.
  const toggleWeek = (week: number) => {
    if (barHint) {
      setBarHint(false);
      weekBarHintStorage.markOpened();
    }
    setOpenWeek((open) => (open === week ? null : week));
  };

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView ref={forecastScroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenHeader
          eyebrow={semester.label}
          title="Forecast"
          week={semester.currentWeek}
          weeks={weeksIn(semester)}
          right={<LoadPill hours={thisWeekHours} capacity={thisWeekCapacity} />}
        />

        <Text style={styles.forecastDescription}>
          See how much schoolwork you have each week and plan ahead.
        </Text>

        <SampleBanner />

        {reminder !== null && (
          <ReminderCard
            reminder={reminder}
            onOpen={() => {
              setReminder(null);
              router.push('/week');
            }}
            onDismiss={() => setReminder(null)}
          />
        )}

        {question !== null && (
          <CheckinCard
            question={question}
            weeks={weeksIn(semester)}
            tasks={semester.tasks.filter(
              (t) => t.courseId === question.courseId && !t.done && t.dueWeek >= semester.currentWeek
            )}
            onSaved={replaceTasks}
            onClose={() => setQuestion(null)}
          />
        )}

        <View testID="forecast-chart" style={styles.card}
          onLayout={(event) => { chartY.current = event.nativeEvent.layout.y; }}>
          <WeekFigures
            hoursThisWeek={thisWeekHours}
            capacity={thisWeekCapacity}
            wallWeek={wall?.week ?? null}
          />
          <WeekStrip
            loads={loads}
            capacity={semester.weeklyCapacity}
            currentWeek={semester.currentWeek}
            selectedWeek={openWeek ?? semester.currentWeek}
            wallWeek={wall?.week ?? null}
            onSelectWeek={toggleWeek}
            onSaveCapacity={setWeeklyCapacity}
            capacityOf={capacityOf}
            hint={barHint}
          />
        </View>

        {openWeek !== null && (
          <WeekDetail
            week={openWeek}
            hours={hoursInWeek(loads, openWeek)}
            assignments={assignmentsInWeek(semester.tasks, openWeek, weeksIn(semester))}
            unestimated={semester.tasks.filter(
              (task) => !task.done && task.estimatedHours === null && task.dueWeek === openWeek
            )}
            courses={semester.courses}
            currentWeek={semester.currentWeek}
            capacityOf={capacityOf}
            onOpenTask={(id) => router.push({ pathname: '/task/[id]', params: { id } })}
            hoursControls={
              <WeekHoursEditor
                key={openWeek}
                week={openWeek}
                weeklyCapacity={semester.weeklyCapacity}
                ownHours={ownWeekHours(semester, openWeek)}
                onSave={(hours) => setWeekHours(openWeek, hours)}
                onSaved={showChart}
              />
            }
          />
        )}

        <WallCard
          wall={wall}
          period={period}
          capacity={wall ? capacityOf(wall.week) : semester.weeklyCapacity}
          currentWeek={semester.currentWeek}
          recommendation={recommendation}
          recommendationCourse={courseLabelFor(recommendation?.task.courseId)}
          onPlan={() => router.push('/week')}
          onOpenTask={(id) => router.push({ pathname: '/task/[id]', params: { id } })}
        />

        <View style={styles.rows}>
          <SummaryRow
            testID="heads-up-row"
            icon="notifications"
            tint={theme.moderate}
            title="Heads up"
            detail={
              notices.length === 0
                ? `Nothing coming up in the next ${LOOKAHEAD_WEEKS} weeks`
                : `${busyCourses} ${busyCourses === 1 ? 'course gets' : 'courses get'} busy in the next ${LOOKAHEAD_WEEKS} weeks`
            }
            onPress={() => router.push('/courses')}
          />
          <View style={styles.divider} />
          <SummaryRow
            testID="course-spikes-row"
            icon="pulse"
            tint={theme.heavy}
            title="Busiest weeks"
            detail={
              heaviest === null
                ? 'No course stands out'
                : `${heaviest.course.code} is busiest in week ${heaviest.peakWeek}`
            }
            onPress={() => router.push('/courses')}
          />
          {calendarProblem !== null ? (
            <>
              <View style={styles.divider} />
              <SummaryRow
                testID="calendar-row"
                icon="calendar"
                tint={theme.heavy}
                title="Moodle calendar link stopped working"
                detail={calendarProblem}
                onPress={() => router.push('/courses')}
              />
            </>
          ) : (
            calendar !== null &&
            calendar.changes.length + calendar.newEvents > 0 && (
              <>
                <View style={styles.divider} />
                <SummaryRow
                  testID="calendar-row"
                  icon="calendar"
                  tint={theme.accent}
                  title="Moodle calendar"
                  detail={calendarSummary(calendar)}
                  onPress={() => router.push('/calendar')}
                />
              </>
            )
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: theme.space.md, gap: theme.space.md, paddingBottom: theme.space.xl },
  card: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.rule,
    padding: theme.space.md,
    gap: theme.space.sm,
  },
  forecastDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: theme.muted,
  },
  rows: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.rule,
  },
  divider: { height: 1, backgroundColor: theme.rule, marginLeft: 68 },
});
