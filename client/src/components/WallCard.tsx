import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { startPhrase } from '../lib/tasks';
import { CrunchWindow, WeekLoad } from '../lib/types';
import { StartRecommendation, wholeHours } from '../lib/workload';
import { Theme, useStyles, useTheme } from '../theme';

type Props = {
  /** The next week over capacity, or null when every remaining week fits. */
  wall: WeekLoad | null;
  /** The run of over-capacity weeks the wall belongs to. */
  period: CrunchWindow | null;
  capacity: number;
  currentWeek: number;
  /** What to start to ease the wall, when there is something to start. */
  recommendation: StartRecommendation | null;
  /** The course the recommended assignment belongs to, as "CS 262 · Software Engineering". */
  recommendationCourse?: string;
  /** Opens the planning view for the week. */
  onPlan: () => void;
  /** Opens the assignment named in the recommendation. */
  onOpenTask: (id: string) => void;
};

/**
 * The one place on Forecast that tells the student what to do. It leads with
 * the action ("Start Midterm 1 in week 5."), then says why: the next week over
 * capacity with both figures, and how long the heavy stretch lasts. It is the
 * only solid-colour card in the app, so it reads as the thing to act on.
 */
export function WallCard({
  wall,
  period,
  capacity,
  currentWeek,
  recommendation,
  recommendationCourse,
  onPlan,
  onOpenTask,
}: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  if (wall === null) {
    return (
      <View testID="crunch-summary" style={[styles.card, styles.clearCard]}>
        <View style={[styles.bubble, styles.clearBubble]}>
          <Ionicons name="checkmark-done" size={20} color={theme.calm} />
        </View>
        <View style={styles.clearText}>
          <Text style={styles.clearTitle}>No heavy weeks ahead</Text>
          <Text style={styles.clearSub}>Every week left fits in your {capacity} hours</Text>
        </View>
      </View>
    );
  }

  const why = (
    <Text style={recommendation !== null ? styles.why : styles.headline}>
      Week {wall.week} needs {wholeHours(wall.hours)} hours. You&apos;ve set aside {capacity} hours.
    </Text>
  );

  return (
    <View testID="crunch-summary" style={styles.card}>
      <View style={styles.eyebrowRow}>
        <Ionicons name="flag" size={13} color={theme.onAccentSoft} />
        <Text style={styles.eyebrow}>Next heavy week · week {wall.week}</Text>
      </View>

      {recommendation !== null ? (
        <View testID="start-recommendation" style={styles.stack}>
          {recommendationCourse !== undefined && recommendationCourse !== '' && (
            <Text testID="start-recommendation-course" style={styles.course}>
              {recommendationCourse}
            </Text>
          )}
          <Pressable accessibilityRole="link" style={styles.recommendationLink}
            accessibilityLabel={`${startPhrase(recommendation.task)} ${recommendation.startWeek <= currentWeek ? 'now' : `in week ${recommendation.startWeek}`}.`}
            onPress={() => onOpenTask(recommendation.task.id)}>
          <Text style={[styles.headline, styles.linkTitle]}>
            {startPhrase(recommendation.task)}{' '}
            {recommendation.startWeek <= currentWeek
              ? 'now'
              : `in week ${recommendation.startWeek}`}
            .
          </Text>
          <Ionicons name="chevron-forward" size={20} color={theme.onAccent} />
          </Pressable>
          <Text style={styles.why}>
            About {wholeHours(recommendation.task.estimatedHours ?? 0)} hours of work.
          </Text>
          {why}
          {period !== null && period.endWeek > period.startWeek && (
            <Text testID="crunch-period" style={styles.why}>
              Weeks {period.startWeek} to {period.endWeek} need more time than you set aside outside class
            </Text>
          )}
          <Pressable
            testID="plan-link"
            accessibilityRole="link"
            accessibilityLabel="Plan this week"
            onPress={onPlan}
            style={styles.plan}
          >
            <Text style={styles.planText}>Plan this week</Text>
            <Ionicons name="arrow-forward" size={16} color={theme.accent} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.stack}>
          {why}
          {period !== null && period.endWeek > period.startWeek && (
            <Text testID="crunch-period" style={styles.why}>
              Weeks {period.startWeek} to {period.endWeek} need more time than you set aside outside class
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  recommendationLink: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  linkTitle: { flex: 1, textDecorationLine: 'underline' },
  course: { color: theme.onAccentSoft, fontSize: 13, fontWeight: '700' },
  card: {
    backgroundColor: theme.accent,
    borderRadius: 14,
    padding: theme.space.md,
    gap: theme.space.sm,
  },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: theme.onAccentSoft,
  },
  stack: { gap: 4 },
  headline: { fontSize: 20, fontWeight: '800', color: theme.onAccent, lineHeight: 26 },
  why: { fontSize: 13, color: theme.onAccentSoft, lineHeight: 18 },
  plan: {
    ...theme.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: theme.onAccent,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: theme.space.sm,
  },
  planText: { fontSize: 13, fontWeight: '800', color: theme.accent },
  clearCard: {
    backgroundColor: theme.surface,
    borderWidth: 1,
    borderColor: theme.rule,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.space.md,
  },
  bubble: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  clearBubble: { backgroundColor: `${theme.calm}22` },
  clearText: { flex: 1, gap: 2 },
  clearTitle: { fontSize: 15, fontWeight: '800', color: theme.ink },
  clearSub: { fontSize: 13, color: theme.muted },
});
