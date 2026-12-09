import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { parseIsoDate, toIsoDate } from '../lib/week';
import { Theme, useStyles } from '../theme';

type Props = {
  /** The date the semester begins, as YYYY-MM-DD, or null when none is set. */
  value: string | null;
  /** Called with a real YYYY-MM-DD date when the student picks one. */
  onChange: (date: string) => void;
  testID?: string;
  accessibilityLabel?: string;
};

/** The date as words, so the student can check it before saving. */
function display(value: string | null): string {
  const date = value ? parseIsoDate(value) : null;
  if (!date) return 'Choose a date';
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * #259: the day the student's semester began. On the phone this is the
 * platform's own date picker; on the web it is a plain YYYY-MM-DD box
 * (SemesterStartPicker.web.tsx).
 */
export function SemesterStartPicker({
  value,
  onChange,
  testID = 'semester-start',
  accessibilityLabel = 'Semester start date',
}: Props) {
  const styles = useStyles(makeStyles);
  // iOS shows a spinner in place; Android opens a dialog from the button.
  const [open, setOpen] = useState(Platform.OS === 'ios');
  const current = (value ? parseIsoDate(value) : null) ?? new Date();

  const handle = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (event.type === 'set' && date) onChange(toIsoDate(date));
  };

  return (
    <View>
      <Pressable
        testID={`${testID}-button`}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={() => setOpen(true)}
        style={styles.button}
      >
        <Text style={styles.value}>{display(value)}</Text>
      </Pressable>
      {open && (
        <DateTimePicker
          testID={testID}
          value={current}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handle}
        />
      )}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  button: {
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
    minHeight: 48,
    justifyContent: 'center',
    backgroundColor: theme.bg,
  },
  value: { fontSize: 16, color: theme.ink },
});