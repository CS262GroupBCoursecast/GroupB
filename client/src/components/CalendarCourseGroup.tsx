import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { courseQuery } from '../lib/calendar-courses';
import { Course } from '../lib/types';
import { Theme, useStyles, useTheme } from '../theme';
import { CoursePicker } from './CoursePicker';

type Props = {
  source: string | null;
  eventTitle: string;
  count: number;
  courses: Course[];
  courseId: string | null;
  disabled: boolean;
  onPlace: (id: string) => void;
  onAdded: (course: Course) => void;
  onBusyChange: (busy: boolean) => void;
  onSkip: () => void;
  children: React.ReactNode;
};

/** One course decision for all events carrying the same Moodle course label. */
export function CalendarCourseGroup({ source, eventTitle, count, courses, courseId, disabled, onPlace, onAdded, onBusyChange, onSkip, children }: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const [choosing, setChoosing] = useState(false);
  const label = source ?? eventTitle;
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.heading}>{source ? `From Moodle: ${source}` : 'No course in Moodle'}</Text>
      <Text style={styles.note}>{count === 1 ? 'Choose the course for this assignment.' : `Choose once for these ${count} assignments.`}</Text>
      <View style={styles.choices}>
        <Text style={styles.note}>{courseId === null ? 'Which course?' : 'Course'}</Text>
        {courses.map((course) => (
          <Pressable key={course.id} accessibilityRole="button"
            accessibilityLabel={`Put ${label} in ${course.code}`}
            accessibilityState={{ selected: course.id === courseId, disabled }} disabled={disabled}
            onPress={() => onPlace(course.id)} style={[styles.chip, course.id === courseId && styles.chipOn]}>
            <Text style={[styles.note, course.id === courseId && styles.selected]}>{course.code}</Text>
          </Pressable>
        ))}
      </View>
      {courseId === null && <Text style={styles.note}>If its course is missing, find it in the catalog or create it.</Text>}
      {choosing ? (
        <>
          <CoursePicker initialQuery={source ? courseQuery(source) : ''} disabled={disabled} onBusyChange={onBusyChange}
            onAdded={(course) => { onAdded(course); setChoosing(false); }} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Cancel course search for ${label}`}
            disabled={disabled} style={theme.touchTarget} onPress={() => setChoosing(false)}>
            <Text style={styles.link}>Back to calendar review</Text>
          </Pressable>
        </>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Add a course for ${label}`}
          disabled={disabled} style={theme.touchTarget} onPress={() => setChoosing(true)}>
          <Text style={styles.link}>Add a course</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={`Skip ${label} for this import`}
        disabled={disabled} style={theme.touchTarget} onPress={onSkip}>
        <Text style={styles.link}>{source ? 'Skip this course for this import' : 'Skip this event for this import'}</Text>
      </Pressable>
      {children}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  group: { gap: theme.space.sm, marginBottom: theme.space.md },
  heading: { color: theme.ink, fontSize: 16, fontWeight: '700' },
  note: { color: theme.muted, fontSize: 13 },
  link: { color: theme.accent, fontWeight: '700', fontSize: 14 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.sm },
  chip: { ...theme.touchTarget, justifyContent: 'center', borderWidth: 1, borderColor: theme.rule, borderRadius: 999, paddingHorizontal: 12 },
  chipOn: { backgroundColor: theme.accentSoft, borderColor: theme.accent },
  selected: { color: theme.accent, fontWeight: '700' },
});
