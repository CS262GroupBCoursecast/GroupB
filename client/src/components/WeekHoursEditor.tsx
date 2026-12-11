import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { Theme, useStyles, useTheme } from '../theme';
import { BusyLabel } from './Busy';

type Props = {
  week: number;
  /** The student's weekly number, which a week without its own hours uses. */
  weeklyCapacity: number;
  /** This week's own hours, or null when it uses the weekly number. */
  ownHours: number | null;
  /** Keeps the week's hours, or clears them with null. Rejects when they could not be kept. */
  onSave: (hours: number | null) => Promise<void>;
  /** Called only after hours are kept, so Forecast can bring the chart into view. */
  onSaved?: () => void;
};

/**
 * #148: one week's hours, under that week's assignments. Some weeks differ
 * (10 hours this week, 20 next), so a week can be given its own hours, which
 * replace the weekly number there and nowhere else. "Use my weekly hours"
 * clears them again. Like the weekly editor (US-32), nothing changes until
 * the hours are saved, and a failed save leaves them as they were.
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
  const confirmation = saved?.week === week ? (
    <Text testID="own-week-hours-saved" style={styles.note} accessibilityLiveRegion="polite">{saved.text}</Text>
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
        ? `Saved. Week ${week} uses your weekly ${weeklyCapacity} hours again.`
        : `Saved. Week ${week}'s line is now at ${value} hours; the rest stay at ${weeklyCapacity}.`;
      setSaved({ week, text: message });
      // accessibilityLiveRegion reads the message on Android only. On iOS,
      // say it to VoiceOver, after whatever it is saying, as the screen
      // scrolls back to the chart.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
      onSaved?.();
    } catch {
      setProblem(`Could not save. Week ${week} still has ${hours} hours.`);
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
    // The weekly number typed in: the week no longer needs its own hours.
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
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {ownHours === null
              ? `You set aside ${hours} hours in week ${week}, your weekly number`
              : `You set aside ${hours} hours in week ${week}, set for this week only`}
          </Text>
          <Pressable
            testID="own-week-hours-change"
            accessibilityRole="button"
            accessibilityLabel={`Change the hours you set aside in week ${week}, now ${hours}`}
            style={theme.touchTarget}
            onPress={() => {
              setText(String(hours));
              setProblem(null);
              setSaved(null);
              setEditing(true);
            }}
          >
            <Text style={styles.link}>Change</Text>
          </Pressable>
          {ownHours !== null && (
            <Pressable
              testID="own-week-hours-clear"
              accessibilityRole="button"
              accessibilityLabel={`Use your weekly ${weeklyCapacity} hours in week ${week}`}
              accessibilityState={{ busy: saving }}
              disabled={saving}
              style={theme.touchTarget}
              onPress={() => void keep(null)}
            >
              <BusyLabel busy={saving} label="Use my weekly hours" busyLabel="Saving…" style={styles.link} />
            </Pressable>
          )}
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
      <Text style={styles.label}>Hours you set aside in week {week}</Text>
      <View style={styles.row}>
        <TextInput
          testID="own-week-hours-input"
          accessibilityLabel={`Hours you set aside in week ${week}`}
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
          Whole hours, {MIN_WEEKLY_HOURS} to {MAX_WEEKLY_HOURS}. Only week {week} changes; your weekly number stays {weeklyCapacity}.
        </Text>
      )}
      {confirmation}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.space.sm,
    paddingTop: theme.space.xs,
  },
  note: { fontSize: 12, color: theme.muted },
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
