import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { HOURS_WORDS } from '../lib/hours-words';
import { Theme, useStyles, useTheme } from '../theme';
import { BusyLabel, SAVED_MS, SavedNote } from './Busy';

type Props = {
  week: number;
  /** The student's hours a week, which a week without its own hours uses. */
  weeklyCapacity: number;
  /** This week's own hours, or null when it uses the hours a week. */
  ownHours: number | null;
  /** Keeps the week's hours, or clears them with null. Rejects when they could not be kept. */
  onSave: (hours: number | null) => Promise<void>;
  /** Called only after hours are kept, so Forecast can bring the chart into view. */
  onSaved?: () => void;
};

/**
 * #148: one week's hours, under that week's assignments. Some weeks differ
 * (10 hours this week, 20 next), so a week can be given its own hours, which
 * replace the hours a week there and nowhere else. "Go back to 10 hours a
 * week" clears them again. Like the weekly editor (US-32), nothing changes
 * until the hours are saved, and a failed save leaves them as they were.
 *
 * #354: "Change hours for week 5" is a real button with an icon, not a small
 * link after a sentence, which a participant in usability test 2 never
 * tapped. The week's number and the hours a week sit side by side so the
 * difference shows, and a save flashes "Saved" for a moment (#322) rather
 * than leaving a sentence behind. The words are in HOURS_WORDS.
 */
export function WeekHoursEditor({ week, weeklyCapacity, ownHours, onSave, onSaved }: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ week: number; text: string } | null>(null);
  const [shownWeek, setShownWeek] = useState(week);
  if (shownWeek !== week) {
    setShownWeek(week);
    setSaved(null);
  }
  const activeWeek = useRef<number | null>(week);
  useEffect(() => {
    activeWeek.current = week;
    return () => { activeWeek.current = null; };
  }, [week]);
  // "Saved" goes away by itself, like the other saves (#322).
  useEffect(() => {
    if (saved === null) return;
    const timer = setTimeout(() => setSaved(null), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved]);
  const confirmation = saved?.week === week ? (
    <View style={styles.saved}><SavedNote testID="own-week-hours-saved" label={saved.text} /></View>
  ) : null;
  const hours = ownHours ?? weeklyCapacity;

  const keep = async (value: number | null) => {
    setSaving(true);
    setProblem(null);
    setSaved(null);
    try {
      await onSave(value);
      if (activeWeek.current !== week) return;
      setEditing(false);
      const message = value === null
        ? HOURS_WORDS.week.savedWeekly(week, weeklyCapacity)
        : HOURS_WORDS.week.saved(week, value, weeklyCapacity);
      setSaved({ week, text: message });
      // accessibilityLiveRegion reads the message on Android only. On iOS,
      // say it to VoiceOver, after whatever it is saying, as the screen
      // scrolls back to the chart.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
      onSaved?.();
    } catch {
      setProblem(HOURS_WORDS.week.notSaved(week, hours));
    } finally {
      setSaving(false);
    }
  };

  const save = () => {
    Keyboard.dismiss(); // number pads have no return key (usability test 2)
    const parsed = parseWeeklyHours(text);
    if (parsed === null) {
      setProblem(`Enter whole hours from ${MIN_WEEKLY_HOURS} to ${MAX_WEEKLY_HOURS}.`);
      return;
    }
    // The hours a week typed in: the week no longer needs its own hours.
    const wanted = parsed === weeklyCapacity ? null : parsed;
    // Nothing would change, so there is nothing to keep.
    if (wanted === ownHours) {
      setEditing(false);
      return;
    }
    void keep(wanted);
  };

  if (!editing) {
    return (
      <View>
        <View testID="own-week-hours" style={styles.line}>
          <View testID="own-week-hours-line" style={styles.chips} accessible accessibilityLiveRegion="polite">
            <Text testID="own-week-hours-chip" style={[styles.chip, ownHours !== null && styles.chipOwn]}>
              {HOURS_WORDS.week.chip(week, hours, ownHours !== null)}
            </Text>
            <Text testID="weekly-hours-chip" style={styles.chip}>{HOURS_WORDS.weekly.chip(weeklyCapacity)}</Text>
          </View>
          <View style={styles.buttons}>
            <Pressable
              testID="own-week-hours-change"
              accessibilityRole="button"
              accessibilityLabel={HOURS_WORDS.week.changeLabel(week, hours)}
              style={styles.button}
              onPress={() => {
                setText(String(hours));
                setProblem(null);
                setSaved(null);
                setEditing(true);
              }}
            >
              <Ionicons name="calendar-number-outline" size={16} color={theme.accent}
                accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
              <Text style={styles.buttonText}>{HOURS_WORDS.week.change(week)}</Text>
            </Pressable>
            {ownHours !== null && (
              <Pressable
                testID="own-week-hours-clear"
                accessibilityRole="button"
                accessibilityLabel={HOURS_WORDS.week.useWeeklyLabel(week, weeklyCapacity)}
                accessibilityState={{ busy: saving }}
                disabled={saving}
                style={styles.back}
                onPress={() => void keep(null)}
              >
                <BusyLabel busy={saving} label={HOURS_WORDS.week.useWeekly(weeklyCapacity)} busyLabel="Saving…" style={styles.link} />
              </Pressable>
            )}
          </View>
          {problem !== null && (
            <Text testID="own-week-hours-problem" style={styles.problem} accessibilityLiveRegion="polite">
              {problem}
            </Text>
          )}
        </View>
        {confirmation}
      </View>
    );
  }

  return (
    <View testID="own-week-hours-editor" style={styles.editor}>
      <Text style={styles.label}>{HOURS_WORDS.week.editor(week)}</Text>
      <View style={styles.row}>
        <TextInput
          testID="own-week-hours-input"
          accessibilityLabel={HOURS_WORDS.week.editor(week)}
          value={text}
          onChangeText={(value) => {
            setText(value);
            setProblem(null);
          }}
          onSubmitEditing={save}
          keyboardType="number-pad"
          returnKeyType="done"
          autoFocus
          selectTextOnFocus
          style={[styles.input, problem !== null && styles.inputProblem]}
        />
        <Pressable
          testID="own-week-hours-save"
          accessibilityRole="button"
          accessibilityState={{ busy: saving }}
          disabled={saving}
          onPress={save}
          style={styles.save}
        >
          <BusyLabel busy={saving} label="Save" busyLabel="Saving…" style={styles.saveText} />
        </Pressable>
        <Pressable
          testID="own-week-hours-cancel"
          accessibilityRole="button"
          style={theme.touchTarget}
          onPress={() => setEditing(false)}
        >
          <Text style={styles.cancel}>Cancel</Text>
        </Pressable>
      </View>
      {problem !== null ? (
        <Text testID="own-week-hours-problem" style={styles.problem} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      ) : (
        <Text style={styles.help}>
          Whole hours, {MIN_WEEKLY_HOURS} to {MAX_WEEKLY_HOURS}. {HOURS_WORDS.week.othersStay(weeklyCapacity)}
        </Text>
      )}
      {confirmation}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  line: { gap: theme.space.sm, paddingBottom: theme.space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  chip: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.muted,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  saved: { alignItems: 'flex-start' },
  chipOwn: { color: theme.accent, borderColor: theme.accent, backgroundColor: theme.accentSoft },
  // The button, with "Go back to 15 hours a week" lined up under it.
  buttons: { alignItems: 'flex-start' },
  back: { ...theme.touchTarget, paddingHorizontal: theme.space.md },
  button: {
    ...theme.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: theme.accent,
    borderRadius: 999,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.xs + 2,
  },
  buttonText: { fontSize: 13, fontWeight: '700', color: theme.accent },
  link: { fontSize: 12, fontWeight: '700', color: theme.accent },
  editor: { gap: theme.space.xs, paddingTop: theme.space.xs },
  label: { fontSize: 13, fontWeight: '700', color: theme.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  input: {
    minHeight: 44,
    width: 72,
    borderWidth: 1,
    borderColor: theme.rule,
    borderRadius: theme.radius,
    paddingHorizontal: theme.space.sm,
    paddingVertical: theme.space.xs,
    fontSize: 15,
    color: theme.ink,
    backgroundColor: theme.bg,
  },
  inputProblem: { borderColor: theme.heavy },
  save: {
    ...theme.touchTarget,
    backgroundColor: theme.accent,
    borderRadius: 999,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.xs + 2,
  },
  saveText: { fontSize: 13, fontWeight: '700', color: theme.surface },
  cancel: { fontSize: 13, color: theme.muted },
  help: { fontSize: 11, color: theme.muted },
  problem: { fontSize: 11, fontWeight: '600', color: theme.heavy },
});
