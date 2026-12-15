import { Ionicons } from '@expo/vector-icons';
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
  function courseRow(course: Course & { enrolled?: boolean }, enrolled = course.enrolled === true) {
    return (
      <View key={course.id} style={styles.card}>
        <View style={styles.courseDetails}>
          <Text style={styles.code}>{course.code}</Text>
          {courseName(course) !== null && <Text style={styles.text}>{courseName(course)}</Text>}
        </View>
        {enrolled ? <View style={styles.joined}>
          <Ionicons name="checkmark-circle" size={18} color={theme.calm} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <Text style={styles.joinedText}>Joined</Text>
        </View> : <Pressable accessibilityRole="button" accessibilityLabel={'Join ' + course.code}
          accessibilityState={{ disabled: busy || disabled }} disabled={busy || disabled}
          onPress={() => join(course)} style={styles.joinButton}>
          <Text style={styles.joinText}>Join</Text>
        </Pressable>}
      </View>
    );
  }

  const joinTarget = existing ?? exactMatch;
  const notListed = !searching && query.trim() !== '' && matches.length === 0 && !error;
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
        {notListed && <Text style={styles.notListed}>{`${query.trim()} isn't listed yet`}</Text>}
        {!exactMatch && <Pressable accessibilityRole="button" disabled={busy || disabled} style={notListed ? styles.button : styles.createLink}
          onPress={() => {
            version.current++;
            setSearching(false);
            setError(null);
            setCode(query.trim());
            setName('');
            setCreating(true);
          }}>
          <Text style={notListed ? styles.buttonText : styles.createLinkText}>{notListed ? `Create ${query.trim()}` : 'Not listed? Create it'}</Text>
        </Pressable>}
      </> : <>
        <Text style={styles.text}>{code.trim() ? `Add ${code.trim()} so you and classmates can find it.` : 'Add a course so you and classmates can find it.'}</Text>
        {/* The code box stays put, so a code that matches on the way to a longer one (CS 262 before CS 2620) never takes it away. */}
        <Text style={styles.text}>Course code</Text>
        <TextInput accessibilityLabel="Course code" placeholder="Course code" value={code}
          onChangeText={(text) => { version.current++; setMatches([]); setExisting(null); setCode(text); setError(null); }} editable={!busy && !disabled} autoCorrect={false} style={styles.input} />
        {joinTarget ? <>
          {!('enrolled' in joinTarget && joinTarget.enrolled === true) && <Text style={styles.text}>That code already exists. Join this course?</Text>}
          {courseRow(joinTarget)}
        </> : <>
          <Text style={styles.text}>Course name (optional)</Text>
          <TextInput accessibilityLabel="Course name (optional)" placeholder="e.g. Algorithms" value={name}
            onChangeText={(text) => { setName(text); setError(null); }} editable={!busy && !disabled} style={styles.input} />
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
  // A fixed height, not one made of padding, so iOS centers the text itself.
  // A padding-made height sometimes drew the placeholder low and cut off.
  input: { color: theme.ink, backgroundColor: theme.surface, borderColor: theme.rule, borderWidth: 1,
    borderRadius: theme.radius, height: 48, paddingHorizontal: 12, paddingVertical: 0, fontSize: 16 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.rule, padding: theme.space.md, borderRadius: 14, gap: theme.space.md },
  courseDetails: { flex: 1, gap: theme.space.xs },
  joinButton: { ...theme.touchTarget, paddingHorizontal: theme.space.md, borderWidth: 1, borderColor: theme.accent, borderRadius: 999, alignItems: 'center' },
  joined: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, paddingHorizontal: theme.space.xs },
  joinedText: { color: theme.muted, fontSize: 14 },
  joinText: { color: theme.accent, fontSize: 15, fontWeight: '700' },
  notListed: { color: theme.ink, fontSize: 16, fontWeight: '600' },
  createLink: { ...theme.touchTarget, alignSelf: 'flex-start' },
  createLinkText: { color: theme.accent, fontSize: 15, fontWeight: '600' },
  button: { backgroundColor: theme.accent, borderRadius: theme.radius, padding: 14, alignItems: 'center' },
  buttonText: { color: theme.onAccent, fontWeight: '800', fontSize: 16 },
  error: { color: theme.heavy, fontSize: 16 },
});
