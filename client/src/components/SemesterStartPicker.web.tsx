import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { parseIsoDate } from '../lib/week';
import { Theme, useStyles, useTheme } from '../theme';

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
 * short problem line until it is fixed.
 */
export function SemesterStartPicker({
  value,
  onChange,
  testID = 'semester-start',
  accessibilityLabel = 'Semester start date',
}: Props) {
  const styles = useStyles(makeStyles);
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
    <View>
      <TextInput
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        value={text}
        onChangeText={change}
        placeholder="YYYY-MM-DD"
        autoCapitalize="none"
        autoCorrect={false}
        style={[styles.input, problem !== null && styles.inputProblem]}
      />
      {problem !== null && (
        <Text testID={`${testID}-problem`} style={styles.problem} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  input: {
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
    fontSize: 18,
    color: theme.ink,
    backgroundColor: theme.bg,
  },
  inputProblem: { borderColor: theme.heavy },
  problem: { fontSize: 12, fontWeight: '600', color: theme.heavy, marginTop: theme.space.xs },
});
