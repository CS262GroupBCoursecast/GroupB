import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { parseIsoDate } from '../lib/week';
import { Theme, useStyles } from '../theme';

type Props = {
  /** The date the semester begins, as YYYY-MM-DD, or null when none is set. */
  value: string | null;
  /** Called with a real YYYY-MM-DD date when the student picks one. */
  onChange: (date: string) => void;
  testID?: string;
  accessibilityLabel?: string;
};

/** The native control uses local calendar fields for both its value and its selection. */
function pickerDate(value: string | null): Date | null {
  const utc = value ? parseIsoDate(value) : null;
  return utc ? new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate()) : null;
}

function selectedDay(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
  const current = pickerDate(value);
  const label = current
    ? current.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Choose a date';

  const handle = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') setOpen(false);
    if (event.type === 'set' && date) onChange(selectedDay(date));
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
        <Text style={styles.value}>{label}</Text>
      </Pressable>
      {open && (
        <DateTimePicker
          testID={testID}
          value={current ?? new Date()}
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