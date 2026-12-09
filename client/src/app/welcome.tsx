import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Welcome } from '../components/Welcome';
import { useKeepAboveKeyboard } from '../lib/keep-above-keyboard';
import { weeksIn } from '../lib/types';
import { useSemester } from '../state/semester-store';
import { useOptionalSession } from '../state/session';
import { Theme, useStyles } from '../theme';

/**
 * US-47 (#162): the welcome, as its own screen. A new account is sent here
 * once after signing up (see (tabs)/_layout.tsx); Help on Forecast and on
 * the empty screens opens it again.
 */
export default function WelcomeScreen() {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const { fromSignUp, newSemester } = useLocalSearchParams<{ fromSignUp?: string; newSemester?: string }>();
  const session = useOptionalSession();
  const { semester, setWeeklyCapacity, setSemesterStartDate, setSemesterWeeks, canLoadSample, loadSample, loadingSample, sampleError } = useSemester();
  // #307: once the sample asked for on step 4 has loaded, show it on Forecast.
  const [sampleAsked, setSampleAsked] = useState(false);
  useEffect(() => {
    if (sampleAsked && !loadingSample && sampleError === null && semester.courses.length > 0) router.replace('/');
  }, [sampleAsked, loadingSample, sampleError, semester.courses.length, router]);

  // Back to wherever the student came from, or Forecast if there is nowhere.
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // The hours card, Save button included, moves above the keyboard (#260). The
  // card sits inside Welcome, whose top is the top of the scroll content.
  const { scrollRef, onLayout, onScroll, onFormLayout } = useKeepAboveKeyboard();

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        onLayout={onLayout}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <Welcome
          capacity={semester.weeklyCapacity}
          courseCount={semester.courses.length}
          startDate={semester.semesterStartDate ?? null}
          onSaveStartDate={setSemesterStartDate}
          semesterWeeks={weeksIn(semester)}
          onSaveSemesterWeeks={setSemesterWeeks}
          requireStartDate={fromSignUp === '1' || newSemester === '1'}
          initialStep={newSemester === '1' ? 2 : 1}
          onSaveHours={setWeeklyCapacity}
          onAddCourse={() => router.replace('/add-course')}
          onLinkCalendar={process.env.EXPO_PUBLIC_USE_FIXTURE !== '1'
            ? () => router.replace('/calendar-link')
            : undefined}
          onAddSyllabus={process.env.EXPO_PUBLIC_USE_FIXTURE !== '1'
            ? () => router.replace('/syllabus')
            : undefined}
          onTrySample={canLoadSample ? () => {
            setSampleAsked(true);
            void loadSample();
          } : undefined}
          loadingSample={loadingSample}
          sampleError={sampleAsked ? sampleError : null}
          onClose={close}
          accountEmail={fromSignUp === '1' ? session?.email : null}
          onStartOver={session?.restartSignUp}
          onHoursLayout={onFormLayout}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
});
