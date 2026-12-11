import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CatalogCourse, createCourse, enrollInCourse, searchCatalog } from '../lib/api';
import { courseName } from '../lib/course-label';
import { Course } from '../lib/types';
import { Theme, useStyles, useTheme } from '../theme';
import { BusyBars } from './Busy';

type Props = {
  initialQuery?: string;
  onAdded: (course: Course) => void;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
};

function codeKey(code: string) {
  return code.toUpperCase().replace(/[\s._-]/gu, '');
}

/** Shared catalog join/create flow; callers choose where the saved course goes next. */
export function CoursePicker({ initialQuery = '', onAdded, onBusyChange, disabled = false }: Props) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const [query, setQuery] = useState(initialQuery);
  const [matches, setMatches] = useState<CatalogCourse[]>([]);
  const [searching, setSearching] = useState(Boolean(initialQuery.trim()));
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [existing, setExisting] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const version = useRef(0);
  const locked = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const lookup = creating ? code : query;
  const exactMatch = matches.find(course => codeKey(course.code) === codeKey(lookup));

  useEffect(() => {
    const current = version.current;
    let cancelled = false;
    if (!lookup.trim()) return;
    const timer = setTimeout(() => {
      searchCatalog(lookup.trim()).then((courses) => {
        if (!cancelled && mounted.current && version.current === current) setMatches(courses);
      }).catch((e: Error) => {
        if (!cancelled && mounted.current && version.current === current) setError(e.message);
      }).finally(() => {
        if (!cancelled && mounted.current && version.current === current) setSearching(false);
      });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [lookup, creating]);

  function changeQuery(text: string) {
    version.current++;
    setQuery(text);
    setMatches([]);
    setExisting(null);
    setError(null);
    setSearching(Boolean(text.trim()));
  }

  async function save(action: () => Promise<Course | null>) {
    if (locked.current || disabled) return;
    locked.current = true;
    onBusyChange?.(true);
    version.current++;
    setSearching(false);
    setBusy(true);
    setError(null);
    try {
      const course = await action();
      if (course && mounted.current) {
        onAdded(course);
      }
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : 'Could not save the course');
    } finally {
      locked.current = false;
      onBusyChange?.(false);
      if (mounted.current) setBusy(false);
    }
  }

  function join(course: Course) {
    void save(() => enrollInCourse(course.id));
  }
  function courseRow(course: Course, enrolled = false) {
    return (
      <Pressable key={course.id} accessibilityRole="button" accessibilityLabel={'Join ' + course.code}
        accessibilityState={{ disabled: busy || disabled }} disabled={busy || disabled} onPress={() => join(course)} style={styles.card}>
        <Text style={styles.code}>{course.code}</Text>
        {courseName(course) !== null && <Text style={styles.text}>{courseName(course)}</Text>}
        <Text style={styles.note}>{enrolled ? 'Already yours' : 'Join'}</Text>
      </Pressable>
    );
  }

  const joinTarget = existing ?? exactMatch;
  return (
    <View style={styles.content}>
      {!creating ? <>
        <Text style={styles.text}>Find a course by code or name, then choose one to join.</Text>
        <TextInput accessibilityLabel="Search courses" placeholder="Course code or name" value={query}
          editable={!busy && !disabled} onChangeText={changeQuery} style={styles.input} autoCorrect={false} />
        {searching && <View style={styles.working}>
          <BusyBars size="small" color={theme.muted} />
          <Text accessibilityRole="status" style={styles.note}>Searching...</Text>
        </View>}
        {matches.map((course) => courseRow(course, course.enrolled))}
        {!searching && query.trim() !== '' && matches.length === 0 && !error &&
          <Text style={styles.note}>No matching courses.</Text>}
        {!exactMatch && <Pressable accessibilityRole="button" disabled={busy || disabled} style={styles.button}
          onPress={() => {
            version.current++;
            setSearching(false);
            setError(null);
            setCode(query.trim());
            setName('');
            setCreating(true);
          }}>
          <Text style={styles.buttonText}>Create a new course</Text>
        </Pressable>}
      </> : <>
        <Text style={styles.text}>Create a course only if it is not already in the catalog.</Text>
        {/* The code box stays put, so a code that matches on the way to a longer one (CS 262 before CS 2620) never takes it away. */}
        <TextInput accessibilityLabel="Course code" placeholder="Course code" value={code}
          onChangeText={(text) => { version.current++; setMatches([]); setExisting(null); setCode(text); setError(null); }} editable={!busy && !disabled} autoCorrect={false} style={styles.input} />
        {joinTarget ? <>
          <Text style={styles.text}>That code already exists. Join this course?</Text>
          {courseRow(joinTarget)}
        </> : <>
          <Text style={styles.text}>Course name (optional)</Text>
          <TextInput accessibilityLabel="Course name (optional)" placeholder="e.g. Algorithms" value={name}
            onChangeText={(text) => { setName(text); setError(null); }} editable={!busy && !disabled} style={styles.input} />
          <Text style={styles.note}>Code: up to 40 characters. Name: up to 200 characters.</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || disabled }}
            disabled={busy || disabled} style={styles.button}
            onPress={() => {
              // Say what is missing rather than ignoring the tap.
              if (!code.trim()) { setError('Enter the course code to save it.'); return; }
              void save(async () => {
                const result = await createCourse({ code: code.trim(), name: name.trim() || code.trim() });
                if (result.created) return result.course;
                if (mounted.current) setExisting(result.course);
                return null;
              });
            }}>
            <Text style={styles.buttonText}>Save course</Text>
          </Pressable>
        </>}
        <Pressable accessibilityRole="button" disabled={busy || disabled} style={theme.touchTarget} onPress={() => {
          version.current++;
          setMatches([]);
          setCreating(false);
          setExisting(null);
          setError(null);
          setSearching(Boolean(query.trim()));
        }}><Text style={styles.note}>Back to search</Text></Pressable>
      </>}
      {busy && <View style={styles.working}>
        <BusyBars size="small" color={theme.muted} />
        <Text accessibilityRole="status" style={styles.note}>Saving course...</Text>
      </View>}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  content: { padding: theme.space.md, gap: theme.space.md, paddingBottom: theme.space.xl },
  text: { color: theme.ink, fontSize: 16 },
  note: { color: theme.muted, fontSize: 14, padding: theme.space.sm },
  working: { flexDirection: 'row', alignItems: 'center', paddingLeft: theme.space.sm },
  code: { color: theme.ink, fontSize: 17, fontWeight: '800' },
  input: { color: theme.ink, backgroundColor: theme.surface, borderColor: theme.rule, borderWidth: 1,
    borderRadius: theme.radius, padding: 12, fontSize: 16 },
  card: { backgroundColor: theme.surface, padding: theme.space.md, borderRadius: theme.radius, gap: 4 },
  button: { backgroundColor: theme.accent, borderRadius: theme.radius, padding: 14, alignItems: 'center' },
  buttonText: { color: theme.onAccent, fontWeight: '800', fontSize: 16 },
  error: { color: theme.heavy, fontSize: 16 },
});
