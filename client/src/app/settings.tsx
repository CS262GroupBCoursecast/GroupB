import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppearancePicker } from '../components/AppearancePicker';
import { BusyLabel, SavedNote, useSavedFlash } from '../components/Busy';
import { HelpButton } from '../components/HelpButton';
import { HoursPicker } from '../components/HoursPicker';
import { LogOutButton } from '../components/LogOutButton';
import { SemesterStartPicker } from '../components/SemesterStartPicker';
import { SettingsGroup, SettingsRow, SettingsSection } from '../components/SettingsRow';
import { startDateSummary } from '../components/Welcome';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { WEEKS_IN_SEMESTER } from '../lib/types';
import { parseIsoDate } from '../lib/week';
import { useSemester } from '../state/semester-store';
import { useOptionalSession } from '../state/session';
import { Theme, useStyles } from '../theme';

/** A start date as words, or "Not set". */
function dateWords(date: string | null | undefined): string {
  const parsed = date ? parseIsoDate(date) : null;
  if (!parsed) return 'Not set';
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

type Open = 'start' | 'hours' | null;

/**
 * #315: Settings, opened from the gear at the top of every tab. It holds what
 * used to crowd the header (the look, help, log out) and gives the semester
 * its settings: the start date (#304, the same picker as the welcome), the
 * hours a week (the same picker and rules as the welcome), and a place for
 * starting a new semester (#305), greyed out until that is built.
 */
export default function SettingsScreen() {
  const styles = useStyles(makeStyles);
  const session = useOptionalSession();
  const { semester, setSemesterStartDate, setWeeklyCapacity } = useSemester();
  const startDate = semester.semesterStartDate ?? null;

  const [open, setOpen] = useState<Open>(null);
  const [chosen, setChosen] = useState<string | null>(startDate);
  const [hoursText, setHoursText] = useState(String(semester.weeklyCapacity));
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedStart, markStartSaved] = useSavedFlash();
  const [savedHours, markHoursSaved] = useSavedFlash();

  const toggle = (which: Exclude<Open, null>) => {
    setProblem(null);
    setChosen(startDate);
    setHoursText(String(semester.weeklyCapacity));
    setOpen((current) => (current === which ? null : which));
  };

  /** Runs one save, keeps the editor open with the reason if it fails. */
  const keep = async (save: () => Promise<void>, failed: string, done: () => void) => {
    setSaving(true);
    setProblem(null);
    try {
      await save();
      setOpen(null);
      done();
    } catch {
      setProblem(failed);
    } finally {
      setSaving(false);
    }
  };

  const saveStart = () => {
    if (chosen === null || chosen === startDate) {
      setOpen(null);
      return;
    }
    void keep(() => setSemesterStartDate(chosen), 'Could not save. Your semester start date is unchanged.', markStartSaved);
  };

  const saveHours = () => {
    const hours = parseWeeklyHours(hoursText);
    if (hours === null) {
      setProblem(`Enter whole hours from ${MIN_WEEKLY_HOURS} to ${MAX_WEEKLY_HOURS}.`);
      return;
    }
    if (hours === semester.weeklyCapacity) {
      setOpen(null);
      return;
    }
    void keep(() => setWeeklyCapacity(hours), `Could not save. Your hours are still ${semester.weeklyCapacity}.`, markHoursSaved);
  };

  const summary = chosen === null ? null : startDateSummary(chosen, new Date());

  return (
    <ScrollView testID="settings" contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <SettingsSection title="Appearance" />
      <AppearancePicker />

      <SettingsSection title="Semester" />
      <SettingsGroup>
        <SettingsRow
          testID="settings-start-date"
          icon="calendar-outline"
          title="Start date"
          sub={startDate === null ? undefined : `Week ${semester.currentWeek} of ${WEEKS_IN_SEMESTER}`}
          value={dateWords(startDate)}
          expanded={open === 'start'}
          onPress={() => toggle('start')}
        />
        {open === 'start' && (
          <View style={styles.editor}>
            <SemesterStartPicker value={chosen} onChange={(date) => { setChosen(date); setProblem(null); }} />
            {summary !== null && <Text testID="settings-start-week" style={styles.note}>{summary}</Text>}
            <EditorButtons testID="settings-start-save" saving={saving} onSave={saveStart} onCancel={() => setOpen(null)} />
          </View>
        )}
        {savedStart && <View style={styles.saved}><SavedNote testID="settings-start-saved" /></View>}

        <SettingsRow
          testID="settings-hours"
          icon="time-outline"
          title="Hours a week"
          sub="The dashed line on Forecast"
          value={String(semester.weeklyCapacity)}
          expanded={open === 'hours'}
          onPress={() => toggle('hours')}
        />
        {open === 'hours' && (
          <View style={styles.editor}>
            <HoursPicker
              testID="settings-hours-input"
              text={hoursText}
              fallback={semester.weeklyCapacity}
              invalid={problem !== null}
              onChangeText={(value) => { setHoursText(value); setProblem(null); }}
              onSubmitEditing={saveHours}
            />
            <EditorButtons testID="settings-hours-save" saving={saving} onSave={saveHours} onCancel={() => setOpen(null)} />
          </View>
        )}
        {savedHours && <View style={styles.saved}><SavedNote testID="settings-hours-saved" /></View>}

        <SettingsRow
          testID="settings-new-semester"
          icon="refresh-outline"
          title="Start a new semester"
          sub="Coming soon. It will clear this semester, after asking."
          disabled
        />
      </SettingsGroup>
      {problem !== null && (
        <Text testID="settings-problem" accessibilityLiveRegion="polite" style={styles.problem}>{problem}</Text>
      )}

      <SettingsSection title="Help" />
      <SettingsGroup>
        <HelpButton />
      </SettingsGroup>

      {session !== null && (
        <>
          <SettingsSection title="Account" />
          <SettingsGroup>
            <SettingsRow
              testID="settings-account"
              icon="person-outline"
              title="Signed in as"
              sub={session.email ?? 'Unknown email'}
            />
            <LogOutButton />
          </SettingsGroup>
        </>
      )}
    </ScrollView>
  );
}

/** Save and Cancel under an open editor. */
function EditorButtons({ testID, saving, onSave, onCancel }: {
  testID: string;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.buttons}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ busy: saving, disabled: saving }}
        disabled={saving}
        onPress={onSave}
        style={styles.save}
      >
        <BusyLabel busy={saving} label="Save" busyLabel="Saving…" style={styles.saveText} />
      </Pressable>
      <Pressable accessibilityRole="button" disabled={saving} onPress={onCancel} style={styles.cancel}>
        <Text style={styles.cancelText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  page: { padding: theme.space.md, paddingBottom: theme.space.xl, gap: theme.space.xs, backgroundColor: theme.bg, flexGrow: 1 },
  editor: { paddingHorizontal: 14, paddingBottom: 14, gap: theme.space.sm },
  note: { fontSize: 14, color: theme.ink },
  saved: { paddingHorizontal: 14, paddingBottom: 10 },
  problem: { fontSize: 13, fontWeight: '600', color: theme.heavy, marginTop: theme.space.xs, marginLeft: theme.space.xs },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  save: {
    ...theme.touchTarget,
    flex: 1,
    backgroundColor: theme.accent,
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
  },
  saveText: { color: theme.onAccent, fontWeight: '700', fontSize: 16, textAlign: 'center' },
  cancel: { ...theme.touchTarget, paddingHorizontal: theme.space.md },
  cancelText: { fontSize: 16, fontWeight: '600', color: theme.accent },
});
