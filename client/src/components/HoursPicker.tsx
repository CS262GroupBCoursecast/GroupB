import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { HOURS_WORDS } from '../lib/hours-words';
import { MAX_SEMESTER_WEEKS, MIN_SEMESTER_WEEKS } from '../lib/types';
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
  /**
   * #320: the same control for another whole number, such as the weeks in a
   * semester. Without it, it is the hours a week.
   */
  measure?: Measure;
};

/** What the picker counts: its range, quick picks and words. */
export type Measure = {
  min: number;
  max: number;
  picks: readonly number[];
  /** Under the number: "hours a week". */
  unit: string;
  /** One of them, for "One hour more" and "10 hours": "hour". */
  one: string;
  many: string;
  /** What a screen reader calls the box. */
  label: string;
};

export const HOURS_MEASURE: Measure = {
  min: MIN_WEEKLY_HOURS,
  max: MAX_WEEKLY_HOURS,
  picks: QUICK_HOURS,
  unit: 'hours a week',
  one: 'hour',
  many: 'hours',
  label: HOURS_WORDS.weekly.editor,
};

/** #320: the weeks in a semester. Quick picks are the common term lengths: a quarter, 14, 15 and 16 weeks. */
export const WEEKS_MEASURE: Measure = {
  min: MIN_SEMESTER_WEEKS,
  max: MAX_SEMESTER_WEEKS,
  picks: [10, 14, 15, 16],
  unit: 'weeks',
  one: 'week',
  many: 'weeks',
  label: 'Weeks in the semester',
};

/** A whole number typed in the box, inside the range, or null. */
export function parseWhole(text: string, measure: Measure): number | null {
  if (measure === HOURS_MEASURE) return parseWeeklyHours(text);
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= measure.min && value <= measure.max ? value : null;
}

/** The typed number moved by delta, kept inside the allowed range. */
export function stepNumber(text: string, delta: number, fallback: number, measure: Measure = HOURS_MEASURE): string {
  const current = parseWhole(text, measure) ?? fallback;
  return String(Math.min(measure.max, Math.max(measure.min, current + delta)));
}

/** The typed hours moved by delta, kept inside the weekly hours' range. */
export function stepHours(text: string, delta: number, fallback: number): string {
  return stepNumber(text, delta, fallback, HOURS_MEASURE);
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
export function HoursPicker({ text, onChangeText, onSubmitEditing, invalid = false, fallback, testID = 'hours', measure = HOURS_MEASURE }: Props) {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const hours = parseWhole(text, measure);
  const fewer = useRepeatPress(() => onChangeText(stepNumber(text, -1, fallback, measure)));
  const more = useRepeatPress(() => onChangeText(stepNumber(text, 1, fallback, measure)));

  // At a limit the button is dimmed but stays pressable: a disabled Pressable
  // can miss the finger lifting, which would leave the repeat running.
  const atMin = hours !== null && hours <= measure.min;
  const atMax = hours !== null && hours >= measure.max;

  return (
    <View style={styles.wrap}>
      <View style={styles.stepper}>
        <Pressable
          testID={`${testID}-fewer`}
          accessibilityRole="button"
          accessibilityLabel={`One ${measure.one} fewer`}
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
            accessibilityLabel={measure.label}
            value={text}
            onChangeText={onChangeText}
            onSubmitEditing={onSubmitEditing}
            keyboardType="number-pad"
            returnKeyType="done"
            selectTextOnFocus
            maxLength={2}
            style={[styles.input, invalid && styles.inputProblem]}
          />
          <Text style={styles.unit}>{measure.unit}</Text>
        </View>

        <Pressable
          testID={`${testID}-more`}
          accessibilityRole="button"
          accessibilityLabel={`One ${measure.one} more`}
          accessibilityHint="Hold to keep counting up"
          accessibilityState={{ disabled: atMax }}
          {...more}
          style={[styles.round, atMax && styles.off]}
        >
          <Ionicons name="add" size={24} color={theme.accent} />
        </Pressable>
      </View>

      <View style={styles.chips}>
        {measure.picks.map((value) => {
          const chosen = hours === value;
          return (
            <Pressable
              key={value}
              testID={`${testID}-pick-${value}`}
              accessibilityRole="button"
              accessibilityLabel={`${value} ${value === 1 ? measure.one : measure.many}`}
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
