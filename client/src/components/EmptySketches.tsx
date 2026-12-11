import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme, useStyles, useTheme } from '../theme';
import { ExampleTag } from './ForecastSketch';

/**
 * #316: small made-up pictures of what This week and Courses show, for those
 * screens before the student has any courses. Each is marked "Example" so it
 * is never read as the student's own work, and is hidden from screen readers,
 * like ForecastSketch.
 */

const WEEK_ROWS = [
  { code: 'MATH 251', title: 'Problem set 4', hours: '3 hrs' },
  { code: 'CS 262', title: 'Lab 9', hours: '2 hrs' },
  { code: 'PHIL 153', title: 'Reading response', hours: '1 hr' },
];

/** Three assignments in the order to start them. */
export function WeekSketch() {
  const styles = useStyles(makeStyles);
  return (
    <View testID="week-sketch" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={styles.card}>
      <ExampleTag />
      <View style={styles.list}>
        {WEEK_ROWS.map((row, index) => (
          <View key={row.title} style={styles.row}>
            <View style={styles.rank}><Text style={styles.rankText}>{index + 1}</Text></View>
            <View style={styles.words}>
              <Text style={styles.code}>{row.code}</Text>
              <Text style={styles.title} numberOfLines={1}>{row.title}</Text>
            </View>
            <Text style={styles.side}>{row.hours}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Three courses, each with when it is busiest and a tiny run of its weeks. */
export function CoursesSketch() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const courses = [
    { code: 'MATH 251', line: 'Busiest in week 6', color: theme.heavy, weeks: [6, 9, 8, 20, 12] },
    { code: 'CS 262', line: 'Busiest in week 11', color: theme.moderate, weeks: [5, 8, 10, 7, 16] },
    { code: 'PHIL 153', line: 'Steady all term', color: theme.calm, weeks: [7, 8, 7, 9, 8] },
  ];
  return (
    <View testID="courses-sketch" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={styles.card}>
      <ExampleTag />
      <View style={styles.list}>
        {courses.map((course) => (
          <View key={course.code} style={styles.row}>
            <View style={[styles.stripe, { backgroundColor: course.color }]} />
            <View style={styles.words}>
              <Text style={styles.title}>{course.code}</Text>
              <Text style={styles.side}>{course.line}</Text>
            </View>
            <View style={styles.spark}>
              {course.weeks.map((height, week) => (
                <View key={week} style={[styles.sparkBar, { height, backgroundColor: course.color }]} />
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  card: { backgroundColor: theme.bg, borderRadius: 12, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12 },
  list: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.surface,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  rank: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { fontSize: 12, fontWeight: '800', color: theme.onAccent },
  words: { flex: 1, minWidth: 0 },
  code: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6, color: theme.faint },
  title: { fontSize: 13, fontWeight: '700', color: theme.ink },
  side: { fontSize: 12, color: theme.muted },
  stripe: { width: 6, height: 30, borderRadius: 3 },
  spark: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 22 },
  sparkBar: { width: 5, borderRadius: 1 },
});
