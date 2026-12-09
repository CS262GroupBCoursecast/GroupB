import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { Theme, useStyles, useTheme } from '../theme';

/** The hours offered with one tap. Most students set aside 8 to 20 (#306). */
export const QUICK_HOURS = [8, 10, 15, 20] as const;

/** How long a finger rests on minus or plus before it starts repeating, and how often it repeats. */
export const HOLD_DELAY_MS = 400;
export const REPEAT_MS = 90;

type Props = {
  /** What is in the box, kept as typed so a half-typed number is not changed under the student. */
  text: string;
  onChangeText: (text: string) => void;
  onSubmitEditing?: () => void;
  /** Outlines the number in the problem colour. */
  invalid?: boolean;
  /** The hours to count from when the box does not hold a number. */
  fallback: number;
  testID?: string;
};

/** The typed hours moved by delta, kept inside the allowed range. */
export function stepHours(text: string, delta: number, fallback: number): string {
  const current = parseWeeklyHours(text) ?? fallback;
  return String(Math.min(MAX_WEEKLY_HOURS, Math.max(MIN_WEEKLY_HOURS, current + delta)));
}

/**
 * A tap acts once (onPress). Holding past HOLD_DELAY_MS acts again and keeps
 * acting every REPEAT_MS until the finger lifts. A long press cancels the
 * tap, so a hold never counts one extra. onPress rather than onPressIn for
 * the tap: on the web a quick click only reaches onPressIn when there is an
 * onPress too.
 */
function useRepeatPress(action: () => void) {
  const latest = useRef(action);
  // Each repeat uses the newest hours, not the ones from when the finger went down.
  useLayoutEffect(() => {
    latest.current = action;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => stop, []);

  const repeat = () => {
    latest.current();
    timer.current = setTimeout(repeat, REPEAT_MS);
  };

  return {
    onPress: () => latest.current(),
    onLongPress: () => {
      stop();
      repeat();
    },
    onPressOut: stop,
    delayLongPress: HOLD_DELAY_MS,
  };
}

/**
 * #306: the hours a week as one large number with minus and plus, and quick
 * picks below. Tapping the number still lets the student type it. The range
 * and the checks are the weekly hours' own (lib/capacity.ts).
 */
export function HoursPicker({ text, onChangeText, onSubmitEditing, invalid = false, fallback, testID = 'hours' }: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const hours = parseWeeklyHours(text);
  const fewer = useRepeatPress(() => onChangeText(stepHours(text, -1, fallback)));
  const more = useRepeatPress(() => onChangeText(stepHours(text, 1, fallback)));

  // At a limit the button is dimmed but stays pressable: a disabled Pressable
  // can miss the finger lifting, which would leave the repeat running.
  const atMin = hours !== null && hours <= MIN_WEEKLY_HOURS;
  const atMax = hours !== null && hours >= MAX_WEEKLY_HOURS;

  return (
    <View style={styles.wrap}>
      <View style={styles.stepper}>
        <Pressable
          testID={`${testID}-fewer`}
          accessibilityRole="button"
          accessibilityLabel="One hour fewer"
          accessibilityHint="Hold to keep counting down"
          accessibilityState={{ disabled: atMin }}
          {...fewer}
          style={[styles.round, atMin && styles.off]}
        >
          <Ionicons name="remove" size={24} color={theme.accent} />
        </Pressable>

        <View style={styles.number}>
          <TextInput
            testID={testID}
            accessibilityLabel="Hours you set aside each week"
            value={text}
            onChangeText={onChangeText}
            onSubmitEditing={onSubmitEditing}
            keyboardType="number-pad"
            returnKeyType="done"
            selectTextOnFocus
            maxLength={2}
            style={[styles.input, invalid && styles.inputProblem]}
          />
          <Text style={styles.unit}>hours a week</Text>
        </View>

        <Pressable
          testID={`${testID}-more`}
          accessibilityRole="button"
          accessibilityLabel="One hour more"
          accessibilityHint="Hold to keep counting up"
          accessibilityState={{ disabled: atMax }}
          {...more}
          style={[styles.round, atMax && styles.off]}
        >
          <Ionicons name="add" size={24} color={theme.accent} />
        </Pressable>
      </View>

      <View style={styles.chips}>
        {QUICK_HOURS.map((value) => {
          const chosen = hours === value;
          return (
            <Pressable
              key={value}
              testID={`${testID}-pick-${value}`}
              accessibilityRole="button"
              accessibilityLabel={`${value} hours`}
              accessibilityState={{ selected: chosen }}
              onPress={() => onChangeText(String(value))}
              style={[styles.chip, chosen && styles.chipOn]}
            >
              <Text style={[styles.chipText, chosen && styles.chipTextOn]}>{value}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  wrap: { gap: theme.space.md },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.space.lg },
  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  off: { opacity: 0.35 },
  number: { alignItems: 'center', width: 104 },
  // A fixed width: on the web a text box is as wide as its default size, and
  // would push minus and plus off the screen. Two digits fit.
  input: {
    width: 96,
    fontSize: 52,
    lineHeight: 60,
    fontWeight: '800',
    color: theme.ink,
    textAlign: 'center',
    borderBottomWidth: 2,
    borderBottomColor: theme.accent,
    paddingVertical: 0,
    paddingHorizontal: theme.space.xs,
  },
  inputProblem: { borderBottomColor: theme.heavy },
  unit: { fontSize: 14, color: theme.muted, marginTop: theme.space.xs },
  chips: { flexDirection: 'row', justifyContent: 'center', gap: theme.space.sm },
  chip: {
    minWidth: 52,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: theme.rule,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.space.sm,
  },
  chipOn: { backgroundColor: theme.accent, borderColor: theme.accent },
  chipText: { fontSize: 15, fontWeight: '700', color: theme.ink },
  chipTextOn: { color: theme.onAccent },
});
