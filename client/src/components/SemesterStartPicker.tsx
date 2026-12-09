import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { parseIsoDate, toIsoDate } from '../lib/week';
import { useStyles, useTheme } from '../theme';
import { makeStyles } from './SemesterStartPicker.styles';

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
 * platform's own date picker; on the web it is a typed YYYY-MM-DD box
 * (SemesterStartPicker.web.tsx).
 *
 * #307: the date sits in one field with a calendar icon. Tapping it opens the
 * picker: a calendar on iOS, the system dialog on Android. Picking a day
 * closes it again.
 */
export function SemesterStartPicker({
  value,
  onChange,
  testID = 'semester-start',
  accessibilityLabel = 'Semester start date',
}: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const current = (value ? parseIsoDate(value) : null) ?? new Date();

  const handle = (event: DateTimePickerEvent, date?: Date) => {
    setOpen(false);
    if (event.type === 'set' && date) onChange(toIsoDate(date));
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        testID={`${testID}-button`}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}, ${display(value)}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((shown) => !shown)}
        style={[styles.field, open && styles.fieldOpen]}
      >
        <View style={styles.icon}>
          <Ionicons name="calendar-outline" size={22} color={theme.onAccent} />
        </View>
        <View style={styles.words}>
          <Text style={styles.label}>First day of classes</Text>
          <Text style={[styles.value, value === null && styles.empty]}>{display(value)}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.muted} />
      </Pressable>
      {open && (
        <DateTimePicker
          testID={testID}
          value={current}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          accentColor={theme.accent}
          themeVariant={theme.dark ? 'dark' : 'light'}
          onChange={handle}
        />
      )}
    </View>
  );
}
