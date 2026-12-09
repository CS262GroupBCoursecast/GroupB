import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { parseIsoDate } from '../lib/week';
import { useStyles, useTheme } from '../theme';
import { makeStyles } from './SemesterStartPicker.styles';

type Props = {
  /** The date the semester begins, as YYYY-MM-DD, or null when none is set. */
  value: string | null;
  /** Called with a real YYYY-MM-DD date as soon as the box holds one. */
  onChange: (date: string) => void;
  testID?: string;
  accessibilityLabel?: string;
};

/**
 * #259 on the web: the native picker has no web build, so the student types
 * the date. A real date is passed on straight away; anything else shows a
 * short problem line until it is fixed. #307: it sits in the same field as on
 * the phone, with the calendar icon.
 */
export function SemesterStartPicker({
  value,
  onChange,
  testID = 'semester-start',
  accessibilityLabel = 'Semester start date',
}: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const [text, setText] = useState(value ?? '');
  const [problem, setProblem] = useState<string | null>(null);

  const change = (next: string) => {
    setText(next);
    if (parseIsoDate(next) !== null) {
      setProblem(null);
      onChange(next);
    } else {
      setProblem(next.trim() === '' ? null : 'Use YYYY-MM-DD, like 2026-09-02.');
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.field, problem !== null && styles.fieldProblem]}>
        <View style={styles.icon}>
          <Ionicons name="calendar-outline" size={22} color={theme.onAccent} />
        </View>
        <View style={styles.words}>
          <Text style={styles.label}>First day of classes</Text>
          <TextInput
            testID={testID}
            accessibilityLabel={accessibilityLabel}
            value={text}
            onChangeText={change}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={theme.faint}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
        </View>
      </View>
      {problem !== null && (
        <Text testID={`${testID}-problem`} style={styles.problem} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
    </View>
  );
}
