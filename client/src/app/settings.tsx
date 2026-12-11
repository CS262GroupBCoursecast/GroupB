import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { NewSemesterConfirmation } from '../components/NewSemesterConfirmation';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppearancePicker } from '../components/AppearancePicker';
import { BusyLabel, SavedNote, useSavedFlash } from '../components/Busy';
import { HelpButton } from '../components/HelpButton';
import { HoursPicker, parseWhole, WEEKS_MEASURE } from '../components/HoursPicker';
import { LogOutButton } from '../components/LogOutButton';
import { SemesterStartPicker } from '../components/SemesterStartPicker';
import { SettingsGroup, SettingsRow, SettingsSection } from '../components/SettingsRow';
import { startDateSummary } from '../components/Welcome';
import { MAX_WEEKLY_HOURS, MIN_WEEKLY_HOURS, parseWeeklyHours } from '../lib/capacity';
import { HOURS_WORDS } from '../lib/hours-words';
import { MAX_SEMESTER_WEEKS, MIN_SEMESTER_WEEKS, weeksIn } from '../lib/types';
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

type Open = 'start' | 'weeks' | 'hours' | 'new' | null;

/**
 * #315: Settings, opened from the gear at the top of every tab. It holds what
 * used to crowd the header (the look, help, log out) and gives the semester
 * its settings: the start date (#304, the same picker as the welcome), how
 * many weeks the semester has (#320), the hours a week (the same picker and rules as the welcome), and a place for
 * starting a new semester (#305), after explicit confirmation.
 */
export default function SettingsScreen() {
  const styles = useStyles(makeStyles);
  const session = useOptionalSession();
  const router = useRouter();
  const { semester, setSemesterStartDate, setSemesterWeeks, setWeeklyCapacity } = useSemester();
  const startDate = semester.semesterStartDate ?? null;

  const [open, setOpen] = useState<Open>(null);
  const [chosen, setChosen] = useState<string | null>(startDate);
  const [hoursText, setHoursText] = useState(String(semester.weeklyCapacity));
  const [weeksText, setWeeksText] = useState(String(weeksIn(semester)));
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedStart, markStartSaved] = useSavedFlash();
  const [savedHours, markHoursSaved] = useSavedFlash();
  const [savedWeeks, markWeeksSaved] = useSavedFlash();

  const toggle = (which: Exclude<Open, null>) => {
    setProblem(null);
    setChosen(startDate);
    setHoursText(String(semester.weeklyCapacity));
    setWeeksText(String(weeksIn(semester)));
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

  const saveWeeks = () => {
    const weeks = parseWhole(weeksText, WEEKS_MEASURE);
    if (weeks === null) {
      setProblem(`Enter whole weeks from ${MIN_SEMESTER_WEEKS} to ${MAX_SEMESTER_WEEKS}.`);
      return;
    }
    if (weeks === weeksIn(semester)) {
      setOpen(null);
      return;
    }
    void keep(() => setSemesterWeeks(weeks), `Could not save. Your semester is still ${weeksIn(semester)} weeks.`, markWeeksSaved);
  };

  // #320: a shorter semester keeps the work due after its end; say how much before saving.
  const typedWeeks = parseWhole(weeksText, WEEKS_MEASURE);
  const pastEnd = typedWeeks === null ? 0 : semester.tasks.filter((task) => task.dueWeek > typedWeeks).length;

  const summary = chosen === null ? null : startDateSummary(chosen, new Date(), weeksIn(semester));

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
          sub={startDate === null ? undefined : `Week ${semester.currentWeek} of ${weeksIn(semester)}`}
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
          testID="settings-weeks"
          icon="calendar-number-outline"
          title="Weeks in the semester"
          value={String(weeksIn(semester))}
          expanded={open === 'weeks'}
          onPress={() => toggle('weeks')}
        />
        {open === 'weeks' && (
          <View style={styles.editor}>
            <HoursPicker
              testID="settings-weeks-input"
              measure={WEEKS_MEASURE}
              text={weeksText}
              fallback={weeksIn(semester)}
              invalid={problem !== null}
              onChangeText={(value) => { setWeeksText(value); setProblem(null); }}
              onSubmitEditing={saveWeeks}
            />
            {pastEnd > 0 && (
              <Text testID="settings-weeks-past-end" style={styles.note}>
                {pastEnd === 1 ? '1 assignment is' : `${pastEnd} assignments are`} due after week {typedWeeks}. {pastEnd === 1 ? 'It stays' : 'They stay'}, marked as after the semester.
              </Text>
            )}
            <EditorButtons testID="settings-weeks-save" saving={saving} onSave={saveWeeks} onCancel={() => setOpen(null)} />
          </View>
        )}
        {savedWeeks && <View style={styles.saved}><SavedNote testID="settings-weeks-saved" /></View>}

        <SettingsRow
          testID="settings-hours"
          icon="time-outline"
          title={HOURS_WORDS.weekly.title}
          sub={HOURS_WORDS.weekly.where}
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
      </SettingsGroup>
      {problem !== null && (
        <Text testID="settings-problem" accessibilityLiveRegion="polite" style={styles.problem}>{problem}</Text>
      )}

      <SettingsSection title="Help" />
      <SettingsGroup>
        <HelpButton />
      </SettingsGroup>

      <SettingsSection title="When this semester ends" />
      <SettingsGroup>
        <SettingsRow
          testID="settings-new-semester"
          icon="refresh-outline"
          warning
          title="Start a new semester"
          sub="Clears your courses and assignments"
          expanded={open === 'new'}
          onPress={() => toggle('new')}
        />
        {open === 'new' && (
          <NewSemesterConfirmation
            onCancel={() => setOpen(null)}
            onComplete={() => router.replace({ pathname: '/welcome', params: { newSemester: '1' } })}
          />
        )}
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
