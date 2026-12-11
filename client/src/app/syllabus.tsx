import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DraftBlocker, DraftNotice } from '../components/DraftCard';
import { BusyLabel, BusyPanel } from '../components/Busy';
import { SectionHeader } from '../components/SectionHeader';
import { EmptyState } from '../components/EmptyState';
import { CoursePicker } from '../components/CoursePicker';
import { ImportReview } from '../components/ImportReview';
import { addTasks, AiReading, extractSyllabusText, getAiStatus, readSyllabusWithAi } from '../lib/api';
import { joinCatalogCourse, useCatalogMatch } from '../lib/catalog-match';
import { scanSyllabus } from '../lib/inputs';
import { pickPdf } from '../lib/pick-pdf';
import { checkDraft, Draft, fromReading, isDuplicate, namedCourse, toDraft } from '../lib/review';
import { useSemester } from '../state/semester-store';
import { Theme, useStyles, useTheme } from '../theme';
import { weeksIn } from '../lib/types';

/**
 * US-28: paste a course's syllabus text and see the assignments found in it,
 * plus the lines that could not be read.
 *
 * US-30: before anything is added, the student can fix the title, week and
 * hours of each assignment, or remove it. Add to semester checks every one,
 * saves them with POST /tasks, and only then changes the forecast.
 *
 * US-29: Choose PDF sends a syllabus PDF to the server, puts the text that
 * comes back in the text box, and scans it the same way as pasted text.
 *
 * Issue #145 (AI screen 1): when the server has an AI (GET /ai/status), Find
 * assignments asks it to read the text instead of the simple scanner. Its
 * answer fills the same boxes, so everything after that is unchanged. A week
 * or hours it could not find start empty. If the AI fails for any reason, the
 * scanner runs instead, so a student always gets a result. The grade weights
 * and policies it found are shown for information only: saving them waits on
 * the course tables (#144).
 */
export default function SyllabusScreen() {
  const styles = useStyles(makeStyles);
  const theme = useTheme();
  const { semester, addTasks: addToSemester, addCourse, removeCourse } = useSemester();
  const router = useRouter();
  const [chosenCourseId, setCourseId] = useState(semester.courses[0]?.id ?? '');
  const [addedCourseCode, setAddedCourseCode] = useState<string | null>(null);
  const courseId = chosenCourseId || semester.courses[0]?.id || '';
  const [text, setText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  /** The assignments being reviewed. null until Find assignments is pressed. */
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  /**
   * How many assignments the last reading found, before any were removed.
   * Zero changes the banner and opens the unread lines (#238): with nothing
   * found there is no Add button to point at and no result to bury.
   */
  const [foundCount, setFoundCount] = useState(0);
  const [resultText, setResultText] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);
  /** One message per draft, or null when that draft is fine. */
  const [errors, setErrors] = useState<(string | null)[]>([]);
  /** What happened when the student pressed Add to semester. */
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState<{ count: number; courseCode: string; firstWeek: number | null; lastWeek: number | null } | null>(null);
  /** A problem reading the PDF, in words the student can act on. */
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const course = semester.courses.find((c) => c.id === courseId);
  // #318: a syllabus that names another course asks which it is before its assignments are shown.
  const named = namedCourse(resultText, semester.courses, courseId);
  const [answeredRun, setAnsweredRun] = useState<number | null>(null);
  const [addingNamed, setAddingNamed] = useState(false);
  /**
   * Said under the question once it is answered: "CS 262 added to your semester."
   * `left` is the course chosen before, when the answer moved away from it: if
   * it is still empty it was joined by mistake, and can be removed from here.
   */
  const [answerNote, setAnswerNote] = useState<{ run: number; text: string; left?: { id: string; code: string } } | null>(null);
  const [leftNote, setLeftNote] = useState<{ run: number; text: string; problem: boolean } | null>(null);
  const [removingLeft, setRemovingLeft] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinProblem, setJoinProblem] = useState<string | null>(null);
  // The one catalog course with the named code, so the question can say Join and join in one tap.
  const catalogMatch = useCatalogMatch(named !== null && named.courseId === null ? named.code : null);
  /** Possible duplicates the student chose to keep, by index in this reading's list. */
  const [kept, setKept] = useState<{ run: number; indices: number[] }>({ run: -1, indices: [] });
  const [oneByOne, setOneByOne] = useState(false);

  /** Whether the server has an AI to read syllabi with. False until it says so. */
  const [aiAvailable, setAiAvailable] = useState(false);
  /** The AI is reading right now (about 30 seconds). */
  const [aiBusy, setAiBusy] = useState(false);
  /** What the AI read, kept for the weights and policies. null after a scanner run. */
  const [aiReading, setAiReading] = useState<AiReading | null>(null);
  /** Said when the AI could not be used and the scanner ran instead. */
  const [aiNote, setAiNote] = useState<string | null>(null);
  const scrollView = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // A new reading needs a fresh layout even if its results are the same size.
  // Only that run may scroll, once: editing a result must not move the screen.
  const [resultRun, setResultRun] = useState(0);
  const scrollForRun = useRef<number | null>(null);

  useEffect(() => {
    if (semester.courses.length === 0) return;
    let current = true;
    getAiStatus().then((available) => {
      if (current) setAiAvailable(available);
    });
    return () => {
      current = false;
    };
  }, [semester.courses.length]);

  /**
   * Which Find (or PDF) is the current one. A reading can take 30 seconds, and
   * the student may pick another course, another PDF or press Find again
   * meanwhile. Every such action starts a new run, and an answer that arrives
   * for an older run, a result or a failure, is dropped: it must not fill the
   * boxes of the wrong course or overwrite a newer reading.
   */
  const latestRun = useRef(0);

  /** Starts a new run, which makes every run before it stale. */
  const startRun = () => {
    latestRun.current += 1;
    scrollForRun.current = null;
    setAiBusy(false); // the run being replaced no longer owns the wait
    return latestRun.current;
  };

  /** Shows what was found in some syllabus text, ready to review. */
  const findIn = async (syllabusText: string, run: number, forCourseId: string) => {
    const stale = () => run !== latestRun.current;
    setStatus(null);
    setErrors([]);
    setAiNote(null);

    if (aiAvailable) {
      setAiBusy(true);
      try {
        const answer = await readSyllabusWithAi(syllabusText, weeksIn(semester));
        if (stale()) return;
        scrollForRun.current = run;
        setResultRun(run);
        setResultText(syllabusText);
        setDrafts(answer.assignments.map(fromReading));
        setFoundCount(answer.assignments.length);
        setSkipped([]);
        setAiReading(answer);
        return;
      } catch {
        if (stale()) return;
        // Whatever went wrong, the student still gets a result from the scanner.
        setAiNote(
          "Couldn't read this with AI, so the basic reader was used. Check the results below."
        );
      } finally {
        if (!stale()) setAiBusy(false);
      }
    }

    const result = scanSyllabus(syllabusText, forCourseId, weeksIn(semester), semester.semesterStartDate ?? null);
    scrollForRun.current = run;
    setResultRun(run);
    setResultText(syllabusText);
    setDrafts(result.tasks.map(toDraft));
    setFoundCount(result.tasks.length);
    setSkipped(result.skipped);
    setAiReading(null);
  };

  const find = () => {
    Keyboard.dismiss();
    if (!text.trim()) {
      setInputError('Paste your syllabus or choose a PDF first.');
      return;
    }
    setInputError(null);
    return findIn(text, startRun(), courseId);
  };

  /**
   * Which PDF run holds the "Reading the PDF" state. Only that run may clear
   * it, so an older PDF finishing its AI wait cannot clear the state of a
   * newer PDF still being extracted.
   */
  const readingOwner = useRef(0);

  const choosePdf = async () => {
    setPdfError(null);
    // What the student was looking at when the picker opened. The picker can
    // stay open a long time, so the course is the one chosen now, and the file
    // is dropped if anything newer (another course, another Find) happened
    // while it was open. Cancelling changes nothing, so a reading already in
    // progress carries on.
    const openedAt = latestRun.current;
    const forCourseId = courseId;
    const pdf = await pickPdf();
    if (pdf === null) return; // the student cancelled
    if (latestRun.current !== openedAt) return;
    setInputError(null);

    const run = startRun();
    readingOwner.current = run;
    const release = () => {
      if (readingOwner.current === run) setReading(false);
    };
    setReading(true);
    try {
      const extracted = await extractSyllabusText(pdf);
      if (run !== latestRun.current) return; // the course changed, or a newer run began
      setText(extracted.text); // so the student can see, and fix, what was read
      release(); // the PDF is read. The AI wait, if any, has its own message
      await findIn(extracted.text, run, forCourseId);
    } catch (e) {
      if (run !== latestRun.current) return;
      // The server's message says what to do, e.g. "...or paste the syllabus
      // text instead" for a scanned PDF. The text box below is that option.
      setPdfError((e as Error).message);
    } finally {
      release();
    }
  };

  const asking = drafts !== null && drafts.length > 0 && named !== null && answeredRun !== resultRun;

  /** #318: the answer to "Which course is this syllabus for?": same assignments, this course. */
  const answerCourse = (id: string, note: string, movedFrom?: { id: string; code: string }) => {
    setCourseId(id);
    setAnsweredRun(resultRun);
    setAnswerNote({ run: resultRun, text: note, left: movedFrom && movedFrom.id !== id ? movedFrom : undefined });
    setLeftNote(null);
    setAddingNamed(false);
    setJoinProblem(null);
    setErrors([]);
    setStatus(null);
  };

  const joinNamed = async () => {
    if (catalogMatch === null || joining) return;
    setJoining(true);
    setJoinProblem(null);
    try {
      const joined = await joinCatalogCourse(catalogMatch);
      addCourse(joined);
      answerCourse(joined.id, `${joined.code} added to your semester.`, chosenBefore());
    } catch (error) {
      setJoinProblem((error as Error).message);
    } finally {
      setJoining(false);
    }
  };

  /** The course chosen when the question was asked, for answers that move away from it. */
  const chosenBefore = () => (course ? { id: course.id, code: course.code } : undefined);

  // #318: a course the answer moved away from, still in the semester and still
  // empty, so removing it loses nothing. Never offered once it has any work.
  const leftover = answerNote !== null && answerNote.run === resultRun && answerNote.left !== undefined
    && semester.courses.some((c) => c.id === answerNote.left?.id)
    && !semester.tasks.some((t) => t.courseId === answerNote.left?.id)
    ? answerNote.left : null;

  const removeLeftover = async () => {
    if (leftover === null || removingLeft) return;
    setRemovingLeft(true);
    try {
      await removeCourse(leftover.id);
      setLeftNote({ run: resultRun, text: `${leftover.code} removed.`, problem: false });
      // The first-course steps were about this course; with it gone they would contradict the note.
      if (addedCourseCode === leftover.code) setAddedCourseCode(null);
    } catch {
      setLeftNote({ run: resultRun, text: `Could not remove ${leftover.code}. It is still in your semester.`, problem: true });
    } finally {
      setRemovingLeft(false);
    }
  };

  const keptNow = kept.run === resultRun ? kept.indices : [];
  const keep = (index: number) => setKept({ run: resultRun, indices: [...keptNow, index] });
  const duplicateAt = (i: number) =>
    drafts !== null && !keptNow.includes(i) && isDuplicate(drafts[i], semester.tasks, courseId);
  const toCheck = drafts === null ? 0 : drafts.filter((_, i) => duplicateAt(i)).length;

  const chooseCourse = (id: string) => {
    startRun(); // a reading still in flight was for the other course
    setCourseId(id);
    setDrafts(null);
    setSkipped([]);
    setErrors([]);
    setStatus(null);
    setAiReading(null);
    setAiNote(null);
  };

  /** Changes one field of one draft. */
  const edit = (index: number, field: keyof Draft, value: string) => {
    setDrafts((current) =>
      current === null ? current : current.map((d, i) => (i === index ? { ...d, [field]: value } : d))
    );
  };

  const remove = (index: number) => {
    setDrafts((current) => (current === null ? current : current.filter((_, i) => i !== index)));
    setErrors((current) => current.filter((_, i) => i !== index));
    // Kept duplicates after it move up one place.
    setKept((current) => ({ ...current, indices: current.indices.filter((i) => i !== index).map((i) => (i > index ? i - 1 : i)) }));
  };

  const add = async () => {
    if (drafts === null || drafts.length === 0 || aiBusy) return; // not while a reading is about to replace them

    // Check every draft first, so the student sees every problem at once.
    const checked = drafts.map((draft) => checkDraft(draft, weeksIn(semester)));
    setErrors(checked.map((c) => (c.ok ? null : c.error)));
    if (checked.some((c) => !c.ok)) {
      setStatus('Fix the highlighted assignments first.');
      return;
    }

    setSaving(true);
    try {
      const saved = await addTasks(
        checked.map((c) => (c.ok ? { courseId, ...c.value } : null)).filter((t) => t !== null)
      );
      addToSemester(saved);
      setStatus(null);
      setInputError(null);
      setPdfError(null);
      const weeks = saved.map((task) => task.dueWeek);
      setAdded({ count: saved.length, courseCode: course?.code ?? '', firstWeek: weeks.length ? Math.min(...weeks) : null, lastWeek: weeks.length ? Math.max(...weeks) : null });
      setDrafts(null);
      setSkipped([]);
      setText('');
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const addAnother = () => {
    startRun();
    setAdded(null);
    // #318: the first-course steps and their "added" note belong to that first syllabus only.
    setAddedCourseCode(null);
    setInputError(null);
    setPdfError(null);
    setStatus(null);
    setErrors([]);
    setAiReading(null);
    setAiNote(null);
    setReading(false);
    setResultText('');
    setFoundCount(0);
  };

  if (added !== null) {
    const where = added.firstWeek === null ? `To ${added.courseCode}.`
      : added.firstWeek === added.lastWeek ? `To ${added.courseCode}, in week ${added.firstWeek}.`
        : `To ${added.courseCode}, in weeks ${added.firstWeek} to ${added.lastWeek}.`;
    return (
      <ScrollView key="success" contentContainerStyle={styles.successPage}>
        <View testID="syllabus-success" style={styles.success}>
          <View testID="syllabus-success-mark" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.successMark}>
            <Ionicons name="checkmark-done" size={24} color={theme.calm} />
          </View>
          <Text testID="syllabus-status" accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.successTitle}>
            {`${added.count} ${added.count === 1 ? 'assignment' : 'assignments'} added`}
          </Text>
          <Text testID="syllabus-added-location" style={styles.successLocation}>{where}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.button}>
            <Text style={styles.successButtonText}>{added.count === 1 ? 'See it on Forecast' : 'See them on Forecast'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={addAnother} style={styles.anotherButton}>
            <Text style={styles.anotherButtonText}>Add another syllabus</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  if (semester.courses.length === 0) {
    if (process.env.EXPO_PUBLIC_USE_FIXTURE !== '1') {
      return <ScrollView key="course-step" contentContainerStyle={styles.courseStep} keyboardShouldPersistTaps="handled">
        <View style={styles.courseStepIntro}>
          <SyllabusStep step={1} />
        </View>
        <CoursePicker onAdded={(addedCourse) => {
          addCourse(addedCourse);
          setCourseId(addedCourse.id);
          setAddedCourseCode(addedCourse.code);
        }} />
      </ScrollView>;
    }
    return <ScrollView contentContainerStyle={styles.page}>
      <EmptyState title="Add a course first" message="A syllabus needs a course. Add one to start building your semester." />
    </ScrollView>;
  }

  return (
    <ScrollView
      key="form"
      ref={scrollView}
      contentContainerStyle={styles.page}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {addedCourseCode !== null && <>
        <SyllabusStep step={2} />
        <View style={styles.courseConfirmation}>
          <Ionicons name="checkmark-circle" size={20} color={theme.calm} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <Text testID="syllabus-course-added" style={styles.confirmationText}>{`${addedCourseCode} added to your semester.`}</Text>
        </View>
      </>}
      <Text testID="syllabus-guidance" style={styles.guidance}>
        {addedCourseCode !== null ? 'Choose a PDF or paste your syllabus, then check the assignments.' : "Choose your syllabus PDF. We'll find each assignment with its week and hours, and you check them before anything is added."}
      </Text>

      <Text style={styles.heading}>Course</Text>
      <View style={styles.row}>
        {semester.courses.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={`Choose ${c.code}`}
            accessibilityState={{ selected: c.id === courseId }}
            aria-pressed={c.id === courseId}
            onPress={() => chooseCourse(c.id)}
            style={[styles.chip, c.id === courseId && styles.chipOn]}
          >
            <Text style={[styles.text, c.id === courseId && styles.chipTextOn]}>{c.code}</Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        testID="syllabus-pdf"
        accessibilityRole="button"
        accessibilityState={{ disabled: reading }}
        disabled={reading}
        onPress={choosePdf}
        style={[styles.button, reading && styles.buttonOff]}
      >
        <Text style={styles.buttonText}>{reading ? 'Reading the PDF…' : 'Choose PDF'}</Text>
      </Pressable>

      {reading && !aiBusy && (
        <BusyPanel testID="syllabus-loading" message="Reading the PDF. Please wait." />
      )}

      {pdfError !== null && (
        <Text testID="syllabus-pdf-error" style={styles.error}>
          {pdfError}
        </Text>
      )}

      {/* #238: the example is a label, not placeholder text, so it can't be mistaken for real content. */}
      <Text testID="syllabus-paste-label" style={styles.label}>
        Or paste the syllabus, one assignment per line.
      </Text>
      <Text testID="syllabus-paste-example" style={styles.faint}>
        For example: Week 4: Lab report (3 hours), or Feb 3: Quiz (1 hour)
      </Text>
      <TextInput
        testID="syllabus-input"
        accessibilityLabel="Syllabus text"
        accessibilityHint="One assignment per line, for example Week 4: Lab report (3 hours)"
        multiline
        scrollEnabled
        value={text}
        onChangeText={(value) => {
          setText(value);
          setInputError(null);
        }}
        style={styles.input}
      />

      {inputError !== null && <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>{inputError}</Text>}

      <Pressable
        testID="syllabus-find"
        accessibilityRole="button"
        accessibilityState={{ disabled: aiBusy }}
        disabled={aiBusy}
        onPress={find}
        style={[styles.button, aiBusy && styles.buttonOff]}
      >
        <Text style={styles.buttonText}>{aiBusy ? 'Reading your syllabus…' : 'Find assignments'}</Text>
      </Pressable>

      {aiBusy && (
        <BusyPanel testID="syllabus-loading" message="Finding assignments in your syllabus." />
      )}

      {aiBusy && (
        <Text testID="syllabus-ai-wait" accessibilityLiveRegion="polite" style={styles.faint}>
          Reading your syllabus. This takes about 30 seconds.
        </Text>
      )}

      {aiNote !== null && (
        <Text testID="syllabus-ai-note" style={styles.faint}>
          {aiNote}
        </Text>
      )}

      {drafts !== null && (
        <View
          key={resultRun}
          testID="syllabus-results"
          style={styles.results}
          onLayout={(event) => {
            if (scrollForRun.current !== resultRun) return;
            scrollForRun.current = null;
            scrollView.current?.scrollTo({ y: event.nativeEvent.layout.y, animated: true });
          }}
        >
          {asking && named !== null && (
            <View testID="syllabus-course-question" style={styles.question}>
              <Text accessibilityRole="header" style={styles.questionTitle}>Which course is this syllabus for?</Text>
              <Text style={styles.questionText}>
                {`It names ${named.code}, but ${course?.code} is chosen. Choose before checking its assignments.`}
              </Text>
              <View style={styles.questionButtons}>
                {named.courseId !== null ? (
                  <Pressable accessibilityRole="button" style={styles.questionMain}
                    onPress={() => answerCourse(named.courseId ?? courseId, `These assignments go in ${named.code}.`, chosenBefore())}>
                    <Text style={styles.questionMainText}>{`Use ${named.code}`}</Text>
                  </Pressable>
                ) : catalogMatch !== null ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Join ${catalogMatch.code}`}
                    accessibilityState={{ busy: joining, disabled: joining }} disabled={joining}
                    onPress={() => void joinNamed()} style={styles.questionMain}>
                    <Ionicons name="add" size={16} color={theme.onAccent} />
                    <BusyLabel busy={joining} label={`Join ${catalogMatch.code}`} busyLabel="Joining…" style={styles.questionMainText} />
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded: addingNamed }}
                    onPress={() => setAddingNamed(!addingNamed)} style={styles.questionMain}>
                    <Ionicons name="add" size={16} color={theme.onAccent} />
                    <Text style={styles.questionMainText}>{`Add ${named.code}`}</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" disabled={joining}
                  onPress={() => answerCourse(courseId, `These assignments go in ${course?.code}.`)}
                  style={styles.questionOther}>
                  <Text style={styles.questionOtherText}>{`Keep ${course?.code}`}</Text>
                </Pressable>
              </View>
              {joinProblem !== null && <Text accessibilityRole="alert" style={styles.error}>{joinProblem}</Text>}
              {addingNamed && (
                <CoursePicker initialQuery={named.code} onAdded={(addedCourse) => {
                  addCourse(addedCourse);
                  answerCourse(addedCourse.id, `${addedCourse.code} added to your semester.`, chosenBefore());
                }} />
              )}
            </View>
          )}

          {!asking && (
            <>
              {answerNote !== null && answerNote.run === resultRun && (
                <View style={styles.courseConfirmation}>
                  <Ionicons name="checkmark-circle" size={20} color={theme.calm} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
                  <Text testID="syllabus-course-answer" accessibilityLiveRegion="polite" style={styles.confirmationText}>{answerNote.text}</Text>
                </View>
              )}
              {leftover !== null && (leftNote === null || leftNote.run !== resultRun || leftNote.problem) && (
                <View testID="syllabus-remove-left" style={styles.leftOffer}>
                  <Pressable accessibilityRole="button" accessibilityState={{ busy: removingLeft, disabled: removingLeft }}
                    disabled={removingLeft} onPress={() => void removeLeftover()} style={styles.leftButton}>
                    <BusyLabel busy={removingLeft} label={`Remove ${leftover.code} from your semester`} busyLabel="Removing…"
                      style={styles.leftButtonText} />
                  </Pressable>
                  <Text style={styles.faint}>It has no assignments yet.</Text>
                </View>
              )}
              {leftNote !== null && leftNote.run === resultRun && (
                <View style={[styles.courseConfirmation, leftNote.problem && styles.leftProblem]}>
                  <Ionicons name={leftNote.problem ? 'alert-circle' : 'checkmark-circle'} size={20}
                    color={leftNote.problem ? theme.heavy : theme.calm} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
                  <Text testID="syllabus-left-note" accessibilityLiveRegion="polite" style={styles.confirmationText}>{leftNote.text}</Text>
                </View>
              )}

              <View testID="syllabus-review-banner" style={styles.banner}>
                {foundCount === 0 ? (
                  <Text style={styles.bannerText}>
                    No assignments found. Each one needs a week or a date, for example: Week 4: Lab report (3 hours) or
                    Feb 3: Quiz (1 hour).
                    {semester.semesterStartDate ? '' : ' Dates work once your semester start date is set in Settings.'}
                  </Text>
                ) : (
                  <>
                    <Text style={styles.bannerText}>
                      {"Check each assignment's week and hours, and remove anything that isn't an assignment."}
                    </Text>
                    <Text style={styles.bannerNote}>Nothing is added until you tap Add to semester.</Text>
                  </>
                )}
              </View>
              <View style={styles.sectionRow}>
                <View style={styles.sectionLabel}><SectionHeader label="ASSIGNMENTS" /></View>
                <Text style={styles.count}>{drafts.length} FOUND</Text>
              </View>
              <Text style={styles.faint}>
                Found {drafts.length} {drafts.length === 1 ? 'assignment' : 'assignments'} for {course?.code}
              </Text>

              {aiReading !== null && aiReading.dropped > 0 && (
                <DraftNotice testID="syllabus-ai-partial" error>
                  {`${aiReading.dropped} ${aiReading.dropped === 1 ? 'item' : 'items'} in the AI's answer could not be used, so this list may be incomplete. Check it against your syllabus.`}
                </DraftNotice>
              )}

              {/* #318: the same compact rows as a Moodle import, one course, always open. */}
              {drafts.length > 0 && (
                <ImportReview
                  groups={[{
                    key: courseId,
                    title: course?.code ?? '',
                    rows: drafts.map((draft, i) => ({
                      id: String(i),
                      index: i,
                      draft,
                      duplicate: duplicateAt(i)
                        ? `Already in your semester: ${draft.title}, week ${Number(draft.week)} in ${course?.code}. Remove this one, or keep both if it is a different assignment.`
                        : null,
                      error: errors[i] ?? null,
                    })),
                  }]}
                  cards={oneByOne}
                  alwaysOpen
                  open={[courseId]}
                  disabled={saving || aiBusy}
                  weeks={weeksIn(semester)}
                  onToggle={() => {}}
                  onEdit={(id, field, value) => edit(Number(id), field, value)}
                  onRemove={(id) => remove(Number(id))}
                  onKeep={(id) => keep(Number(id))}
                />
              )}

              {aiReading !== null && (aiReading.weights.length > 0 || aiReading.policies.absencesAllowed !== null || aiReading.policies.dropRule !== null) && (
                <View testID="syllabus-ai-extras" style={styles.extras}>
                  <Text style={styles.heading}>Also found in the syllabus</Text>
                  <Text style={styles.faint}>For your information. These are not saved yet.</Text>
                  {aiReading.weights.length > 0 && <SectionHeader label="GRADE WEIGHTS" />}
                  {aiReading.weights.map((weight, i) => (
                    <View key={i} style={styles.valueRow}>
                      <Text style={styles.valueLabel}>{weight.label}</Text>
                      <Text style={styles.value}>{weight.percent}%</Text>
                    </View>
                  ))}
                  {(aiReading.policies.absencesAllowed !== null || aiReading.policies.dropRule !== null) && <SectionHeader label="POLICIES" />}
                  {aiReading.policies.absencesAllowed !== null && (
                    <View style={styles.valueRow}>
                      <Text style={styles.valueLabel}>Absences allowed</Text>
                      <Text style={styles.value}>{aiReading.policies.absencesAllowed}</Text>
                    </View>
                  )}
                  {aiReading.policies.dropRule !== null && (
                    <View style={styles.valueRow}>
                      <Text style={styles.valueLabel}>Drop rule</Text>
                      <Text style={styles.policy}>{aiReading.policies.dropRule}</Text>
                    </View>
                  )}
                </View>
              )}

              {drafts.length > 0 && (
                <Pressable
                  testID="syllabus-add"
                  accessibilityRole="button"
                  accessibilityState={{ disabled: saving || aiBusy || toCheck > 0 }}
                  disabled={saving || aiBusy || toCheck > 0}
                  onPress={add}
                  style={[styles.button, (saving || aiBusy || toCheck > 0) && styles.buttonOff]}
                >
                  <BusyLabel busy={saving} label="Add to semester" busyLabel="Adding…" style={styles.buttonText} />
                </Pressable>
              )}
              {toCheck > 0 && (
                <Text testID="syllabus-to-check" accessibilityLiveRegion="polite" style={styles.faint}>
                  {`${toCheck} ${toCheck === 1 ? 'assignment' : 'assignments'} to check first`}
                </Text>
              )}
              {drafts.length > 0 && (
                <Pressable testID="syllabus-review-mode" accessibilityRole="button" onPress={() => setOneByOne(!oneByOne)}
                  style={styles.modeLink}>
                  <Text style={styles.modeLinkText}>{oneByOne ? 'Back to the short list' : 'Review one by one'}</Text>
                </Pressable>
              )}

              {drafts.length > 0 && <DraftBlocker drafts={drafts} weeks={weeksIn(semester)} />}
            </>
          )}

          {skipped.length > 0 && <UnreadLines lines={skipped} initiallyOpen={foundCount === 0} />}
        </View>
      )}

      {status !== null && (
        <Text testID="syllabus-status" style={styles.text}>
          {status}
        </Text>
      )}
    </ScrollView>
  );
}

/** The two steps of adding a first syllabus, using the welcome's icon tile. */
function SyllabusStep({ step }: { step: 1 | 2 }) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  return <View style={styles.stepHeader}>
    <View style={styles.stepIcon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name={step === 1 ? 'school-outline' : 'document-text-outline'} size={22} color={theme.accent} />
    </View>
    <Text accessibilityRole="header" style={styles.courseStepTitle}>{`Step ${step} of 2: ${step === 1 ? 'Your course' : 'Its syllabus'}`}</Text>
  </View>;
}

/**
 * #238: the lines the basic reader could not read, folded into one row so a
 * long PDF's leftovers do not bury the results. A new reading remounts it
 * (its parent is keyed by run), so it always starts folded.
 */
function UnreadLines({ lines, initiallyOpen }: { lines: string[]; initiallyOpen: boolean }) {
  const theme = useTheme();
  const styles = useStyles(makeStyles);
  const [open, setOpen] = useState(initiallyOpen);
  const count = `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`;
  return (
    <View testID="syllabus-unread" style={styles.unread}>
      <View style={styles.unreadRow}>
        <Text style={[styles.heading, styles.unreadTitle]}>{`Couldn't read ${count}`}</Text>
        <Pressable
          testID="syllabus-unread-toggle"
          accessibilityRole="button"
          accessibilityLabel={open ? `Hide the ${count} we couldn't read` : `Show the ${count} we couldn't read`}
          aria-expanded={open}
          onPress={() => setOpen((was) => !was)}
          style={[theme.touchTarget, styles.unreadToggle]}
        >
          <Text style={styles.link}>{open ? 'Hide' : 'Show'}</Text>
        </Pressable>
      </View>
      {open && lines.map((line, i) => (
        <Text key={i} style={styles.faint}>{line}</Text>
      ))}
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create({
  modeLink: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  // #318: removing a course joined by mistake, a quiet action under the confirmation.
  leftOffer: { gap: 2, paddingHorizontal: theme.space.sm },
  leftButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  leftButtonText: { color: theme.accent, fontSize: 14, fontWeight: '700' },
  leftProblem: { backgroundColor: theme.accentSoft },
  modeLinkText: { color: theme.accent, fontSize: 14, fontWeight: '700' },
  // #318: which course a syllabus is for, asked before its assignments.
  question: {
    backgroundColor: theme.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: theme.moderate,
    padding: theme.space.md,
    gap: theme.space.sm,
  },
  questionTitle: { fontSize: 17, fontWeight: '700', color: theme.ink },
  questionText: { fontSize: 14, lineHeight: 20, color: theme.muted },
  questionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  questionMain: {
    ...theme.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.accent,
    borderRadius: 999,
    paddingHorizontal: theme.space.md,
  },
  questionMainText: { fontSize: 14, fontWeight: '700', color: theme.onAccent },
  questionOther: {
    ...theme.touchTarget,
    borderWidth: 1.5,
    borderColor: theme.rule,
    borderRadius: 999,
    paddingHorizontal: theme.space.md,
  },
  questionOtherText: { fontSize: 14, fontWeight: '700', color: theme.ink },
  courseStep: { flexGrow: 1, backgroundColor: theme.bg, paddingTop: theme.space.md },
  courseStepIntro: { paddingHorizontal: theme.space.md, gap: theme.space.sm },
  courseStepTitle: { flex: 1, color: theme.ink, fontSize: 20, lineHeight: 28, fontWeight: '800' },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  stepIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.accentSoft, alignItems: 'center', justifyContent: 'center' },
  courseConfirmation: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm, backgroundColor: `${theme.calm}22`, padding: theme.space.sm, borderRadius: 12 },
  confirmationText: { flex: 1, color: theme.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  successPage: { flexGrow: 1, backgroundColor: theme.bg, padding: theme.space.md },
  success: { backgroundColor: theme.surface, borderRadius: 14, padding: theme.space.lg, gap: theme.space.md },
  successMark: { width: 48, height: 48, borderRadius: 24, backgroundColor: `${theme.calm}22`, alignItems: 'center', justifyContent: 'center' },
  successTitle: { color: theme.ink, fontSize: 24, lineHeight: 32, fontWeight: '800' },
  successLocation: { color: theme.muted, fontSize: 15, lineHeight: 22, marginTop: -theme.space.sm, marginBottom: theme.space.sm },
  successButtonText: { color: theme.onAccent, fontSize: 15, fontWeight: '700' },
  anotherButton: { ...theme.touchTarget, alignItems: 'center', borderWidth: 1, borderColor: theme.accent, borderRadius: 999, paddingVertical: 14 },
  anotherButtonText: { color: theme.accent, fontSize: 15, fontWeight: '600' },
  guidance: { color: theme.muted, fontSize: 14, lineHeight: 20 },
  bannerNote: { color: theme.accent, fontSize: 14, lineHeight: 20, marginTop: theme.space.xs },
  unread: { gap: theme.space.xs },
  unreadRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  unreadTitle: { flex: 1 },
  unreadToggle: { alignItems: 'flex-end' },
  link: { color: theme.accent, fontSize: 14, fontWeight: '600' },
  page: { padding: theme.space.md, gap: theme.space.sm },
  heading: { color: theme.ink, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.space.xs },
  chip: { ...theme.touchTarget, alignItems: 'center', borderWidth: 1, borderColor: theme.rule, borderRadius: theme.radius, padding: theme.space.xs },
  chipOn: { borderColor: theme.accent, backgroundColor: theme.accentSoft },
  chipTextOn: { color: theme.accent, fontWeight: '700' },
  text: { color: theme.ink },
  input: { height: 180, backgroundColor: theme.surface, borderWidth:1, borderColor: theme.rule, borderRadius: 14, color: theme.ink, fontSize: 15, lineHeight: 21, padding: theme.space.md, textAlignVertical: 'top',},
  button: { backgroundColor: theme.accent, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: theme.surface, fontSize: 15, fontWeight: '700' },
  buttonOff: { opacity: 0.6 },
  results: { gap: theme.space.md, marginTop: theme.space.md },
  faint: { color: theme.faint, fontSize: 13 },
  banner: { backgroundColor: theme.accentSoft, borderRadius: 14, padding: theme.space.md },
  bannerText: { color: theme.accent, fontSize: 17, lineHeight: 24, fontWeight: '600' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  sectionLabel: { flex: 1 },
  count: { color: theme.faint, fontSize: 10, letterSpacing: 1.2, fontWeight: '700' },
  extras: { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.rule, borderRadius: 14, padding: theme.space.md, gap: theme.space.sm },
  valueRow: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md, paddingVertical: theme.space.xs },
  valueLabel: { flex: 1, color: theme.muted, fontSize: 14, lineHeight: 20 },
  value: { color: theme.ink, fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'right' },
  policy: { flex: 1, color: theme.ink, fontSize: 14, lineHeight: 20, textAlign: 'right' },
  error: { color: theme.heavy, fontSize: 13 },
  label: { color: theme.ink, fontSize: 14, fontWeight: '600' },
});
