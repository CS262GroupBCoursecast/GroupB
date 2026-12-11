import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { parseIsoDate } from '../lib/week';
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
 * platform's own date picker; on the web it is a typed YYYY-MM-DD box
 * (SemesterStartPicker.web.tsx).
 *
 * #307: the date sits in one field with a calendar icon. Tapping it opens the
 * picker: a calendar on iOS, the system dialog on Android.
 *
 * Usability test 2: the iOS calendar's year wheel picks a year as soon as it
 * scrolls, and closing on every change hid that, so a tester ended up in the
 * wrong year. On iOS the calendar now stays open, with the full date showing
 * in the field above it, until Done. Android's dialog closes itself.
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
  const current = pickerDate(value);
  const label = current
    ? current.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Choose a date';

  const ios = Platform.OS === 'ios';
  const handle = (event: DateTimePickerEvent, date?: Date) => {
    if (!ios) setOpen(false);
    if (event.type === 'set' && date) onChange(selectedDay(date));
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        testID={`${testID}-button`}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}, ${label}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((shown) => !shown)}
        style={[styles.field, open && styles.fieldOpen]}
      >
        <View style={styles.icon}>
          <Ionicons name="calendar-outline" size={22} color={theme.onAccent} />
        </View>
        <View style={styles.words}>
          <Text style={styles.label}>First day of classes</Text>
          <Text style={[styles.value, value === null && styles.empty]}>{label}</Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.muted} />
      </Pressable>
      {open && (
        <DateTimePicker
          testID={testID}
          value={current ?? new Date()}
          mode="date"
          display={ios ? 'inline' : 'default'}
          accentColor={theme.accent}
          themeVariant={theme.dark ? 'dark' : 'light'}
          onChange={handle}
        />
      )}
      {open && ios && (
        <Pressable
          testID={`${testID}-done`}
          accessibilityRole="button"
          accessibilityLabel="Done choosing the date"
          onPress={() => setOpen(false)}
          style={styles.done}
        >
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      )}
    </View>
  );
}
