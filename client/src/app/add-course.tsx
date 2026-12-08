import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { CoursePicker } from '../components/CoursePicker';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles } from '../theme';

export default function AddCourseScreen() {
  const styles = useStyles(makeStyles);
  if (process.env.EXPO_PUBLIC_USE_FIXTURE === '1') {
    return <Text style={styles.note}>Adding courses needs a server connection. Sample data cannot be changed here.</Text>;
  }
  return <CourseSearch />;
}

function CourseSearch() {
  const router = useRouter();
  const { addCourse } = useSemester();
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <CoursePicker onAdded={(course) => { addCourse(course); router.back(); }} />
    </ScrollView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  note: { color: theme.muted, fontSize: 14, padding: theme.space.sm },
});
