import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { ErrorView, LoadingView } from '../components/ServerStatus';
import { startNewSemester as resetSemesterOnServer, clearSampleSemester, fetchSemester, leaveCourse, loadSampleSemester, saveSemesterStartDate, saveSemesterWeeks, saveWeekHours, saveWeeklyCapacity, TaskChange, updateTask } from '../lib/api';
import { Course, Semester, Task, WeekHours, weeksIn } from '../lib/types';
import { currentWeekFrom } from '../lib/week';

/**
 * Holds the one semester the app knows about, so both screens see the same
 * data. Marking a task done on the week screen has to change the forecast
 * on the semester screen — that shared update is the whole reward loop.
 *
 * Plain React context on purpose. No state library to learn.
 */

type SemesterStore = {
  semester: Semester;
  /** Confirmed reset; state changes only after success. Keeps semester length. */
  startNewSemester: () => Promise<void>;
  /** True when the semester came from the server, false for sample data and tests. */
  fromServer: boolean;
  /** Puts in tasks the server has just changed, matched by id (#155). */
  replaceTasks: (tasks: Task[]) => void;
  /** Drops tasks the server has already deleted (US-50). */
  removeTasks: (taskIds: string[]) => void;
  canLoadSample: boolean;
  loadingSample: boolean;
  sampleError: string | null;
  loadSample: () => Promise<void>;
  /** True when the sample can be taken back out here (only with the server, #262). */
  canClearSample: boolean;
  /**
   * Takes the sample back out, keeping the student's own work (#262). Saves
   * first; rejects, changing nothing, when it could not be cleared.
   */
  clearSample: () => Promise<void>;
  /** Adds a course the server has already enrolled. */
  addCourse: (course: Course) => void;
  /**
   * Takes a course, and every task for it, out of the semester. Saves first;
   * rejects, changing nothing, when it could not be removed.
   */
  removeCourse: (courseId: string) => Promise<void>;
  /** Saves Done or Undo first; rejects without changing the task on failure. */
  toggleDone: (taskId: string) => Promise<void>;
  /**
   * Saves a task's hours or due week (US-44), then uses them
   * everywhere. Rejects, changing nothing, when they could not be saved.
   */
  saveTask: (taskId: string, change: TaskChange) => Promise<void>;
  /** Adds tasks the server has already saved (US-30). */
  addTasks: (tasks: Task[]) => void;
  /**
   * Saves the hours the student has each week (US-32), then uses them
   * everywhere. Rejects, changing nothing, when they could not be saved.
   */
  setWeeklyCapacity: (hours: number) => Promise<void>;
  /**
   * Saves the day the student's semester began (#259), then works out which
   * week it is now from it. Rejects, changing nothing, when it could not be
   * saved.
   */
  setSemesterStartDate: (date: string) => Promise<void>;
  /**
   * Saves how many weeks the semester has (#320), then keeps the current week
   * inside it. Assignments past a shortened end stay. Rejects, changing
   * nothing, when it could not be saved.
   */
  setSemesterWeeks: (weeks: number) => Promise<void>;
  /**
   * Gives one week its own hours (#148), or clears them with null so the
   * weekly number applies again. Saves first, then uses them everywhere.
   * Rejects, changing nothing, when they could not be saved.
   */
  setWeekHours: (week: number, hours: number | null) => Promise<void>;
};

const SemesterContext = createContext<SemesterStore | null>(null);

/** Keeps new weekly hours somewhere, and returns the hours that were kept. */
type SaveCapacity = (hours: number) => Promise<number>;

/**
 * With no server (the fixture switch, and tests that pass `initial`), new
 * hours are kept only on this device, until the app is opened again.
 */
const keepOnDevice: SaveCapacity = async (hours) => hours;

/** Keeps a semester start date somewhere, and returns the date that was kept. */
type SaveStartDate = (date: string) => Promise<string | null>;

/** Like keepOnDevice: with no server, the start date stays on this device. */
const keepStartDateOnDevice: SaveStartDate = async (date) => date;

/** With the server, PATCH /semester saves the date and says what it holds. */
const saveStartDateOnServer: SaveStartDate = (date) => saveSemesterStartDate(date);

/** Keeps a semester length somewhere, and returns the length that was kept (#320). */
type SaveWeeks = (weeks: number) => Promise<number>;
const keepWeeksOnDevice: SaveWeeks = async (weeks) => weeks;
const saveWeeksOnServer: SaveWeeks = (weeks) => saveSemesterWeeks(weeks);

/** Keeps a task's changed fields somewhere, and returns the fields that were kept. */
type SaveTask = (taskId: string, change: TaskChange) => Promise<TaskChange>;

/** Like keepOnDevice: with no server, a task's changes stay on this device. */
const keepTaskOnDevice: SaveTask = async (_taskId, change) => change;

/** With the server, PATCH /tasks/:id saves them, and the task it returns is what was kept. */
const saveTaskOnServer: SaveTask = async (taskId, change) => {
  const task = await updateTask(taskId, change);
  const { dueWeek, estimatedHours, done } = task;
  // The server leaves out a description it does not have, so an absent one was cleared (#310).
  return change.description === undefined
    ? { dueWeek, estimatedHours, done }
    : { dueWeek, estimatedHours, done, description: task.description ?? null };
};

/** Keeps one week's own hours somewhere, and returns every week that has some. */
type SaveWeek = (current: WeekHours[], week: number, hours: number | null) => Promise<WeekHours[]>;

/** Like keepOnDevice: with no server, the weeks' own hours stay on this device. */
const keepWeekOnDevice: SaveWeek = async (current, week, hours) =>
  [...current.filter((w) => w.week !== week), ...(hours === null ? [] : [{ week, hours }])].sort(
    (a, b) => a.week - b.week
  );

/** With the server, PATCH /semester/weeks/:week keeps them and says what it holds. */
const saveWeekOnServer: SaveWeek = (_current, week, hours) => saveWeekHours(week, hours);

/** Takes a course out somewhere, and returns the ids of the tasks that went with it. */
type LeaveCourse = (semester: Semester, courseId: string) => Promise<string[]>;

/** Like keepOnDevice: with no server, the course goes only on this device. */
const leaveOnDevice: LeaveCourse = async (semester, courseId) =>
  semester.tasks.filter((t) => t.courseId === courseId).map((t) => t.id);

/** With the server, POST /courses/:id/leave removes it and says which tasks went. */
const leaveOnServer: LeaveCourse = (_semester, courseId) => leaveCourse(courseId);

/**
 * What the app is given at the top. With no `initial`, the semester is
 * fetched from the server, behind a loading screen and an error screen with
 * a retry. Tests, and the fixture switch in the root layout, pass `initial`
 * to skip the server.
 */
export function SemesterProvider({
  children,
  initial,
}: {
  children: React.ReactNode;
  initial?: Semester;
}) {
  if (initial !== undefined) {
    return (
      <SemesterState
        initial={initial}
        saveCapacity={keepOnDevice}
        saveStartDate={keepStartDateOnDevice}
        saveWeeks={keepWeeksOnDevice}
        persistTask={keepTaskOnDevice}
        saveWeek={keepWeekOnDevice}
        leave={leaveOnDevice}
        fromServer={false}
      >
        {children}
      </SemesterState>
    );
  }
  return <SemesterFromServer>{children}</SemesterFromServer>;
}

/** Fetches the semester once, and only renders the app when it has arrived. */
function SemesterFromServer({ children }: { children: React.ReactNode }) {
  const [semester, setSemester] = useState<Semester | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Changing this number is what makes the effect below run again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchSemester()
      .then((loaded) => {
        if (!cancelled) setSemester(loaded);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };

  if (semester === null) {
    return error === null ? <LoadingView /> : <ErrorView message={error} onRetry={retry} />;
  }
  return (
    <SemesterState
      initial={semester}
      saveCapacity={saveWeeklyCapacity}
      saveStartDate={saveStartDateOnServer}
      saveWeeks={saveWeeksOnServer}
      persistTask={saveTaskOnServer}
      saveWeek={saveWeekOnServer}
      leave={leaveOnServer}
      fetchSample={loadSampleSemester}
      clearSampleOnServer={clearSampleSemester}
      fromServer
    >
      {children}
    </SemesterState>
  );
}

/** Holds the semester in state and hands it, with its updates, to the app. */
function SemesterState({
  children,
  initial,
  saveCapacity,
  saveStartDate,
  saveWeeks,
  persistTask,
  saveWeek,
  leave,
  fromServer,
  fetchSample,
  clearSampleOnServer,
}: {
  children: React.ReactNode;
  initial: Semester;
  saveCapacity: SaveCapacity;
  saveStartDate: SaveStartDate;
  saveWeeks: SaveWeeks;
  persistTask: SaveTask;
  saveWeek: SaveWeek;
  leave: LeaveCourse;
  fromServer: boolean;
  fetchSample?: () => Promise<Semester>;
  clearSampleOnServer?: () => Promise<Semester>;
}) {
  const [semester, setSemester] = useState<Semester>(initial);
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const samplePending = useRef(false);
  const resetPending = useRef<Promise<void> | null>(null);
  // Repeated taps share one save rather than racing two opposite transitions.
  const donePending = useRef(new Map<string, Promise<void>>());

  // #259: the week follows the calendar, so keep it current while the app is
  // open. Recompute when the app comes back to the foreground, and hourly.
  useEffect(() => {
    const refresh = () =>
      setSemester((current) => {
        if (!current.semesterStartDate) return current;
        const week = currentWeekFrom(current.semesterStartDate, new Date(), weeksIn(current));
        return week === null || week === current.currentWeek ? current : { ...current, currentWeek: week };
      });
    refresh();
    const timer = setInterval(refresh, 60 * 60 * 1000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  const value = useMemo<SemesterStore>(
    () => {
      const changeTask = (taskId: string, change: (task: Task) => Partial<Task>) =>
        setSemester((current) => ({
          ...current,
          tasks: current.tasks.map((t) =>
            t.id === taskId ? { ...t, ...change(t) } : t
          ),
        }));

      const saveTask = async (taskId: string, change: TaskChange) => {
        const { description, ...kept } = await persistTask(taskId, change);
        // A task with no description has none at all, rather than a null one (#310).
        changeTask(taskId, () => (description === undefined ? kept : { ...kept, description: description ?? undefined }));
      };

      return {
        semester,
        startNewSemester: () => {
          if (resetPending.current) return resetPending.current;
          const reset = (fromServer ? resetSemesterOnServer() : Promise.resolve({
            ...semester, courses: [], tasks: [], weekHours: [], semesterStartDate: null, currentWeek: 1,
          })).then(kept => { setSemester(kept); }).finally(() => { resetPending.current = null; });
          resetPending.current = reset;
          return reset;
        },
        fromServer,
        removeTasks: (taskIds: string[]) =>
          setSemester((current) => ({
            ...current,
            tasks: current.tasks.filter((t) => !taskIds.includes(t.id)),
          })),
        replaceTasks: (changed: Task[]) =>
          setSemester((current) => ({
            ...current,
            tasks: current.tasks.map((t) => changed.find((c) => c.id === t.id) ?? t),
          })),
        canLoadSample: fetchSample !== undefined,
        loadingSample,
        sampleError,
        loadSample: async () => {
          if (!fetchSample || samplePending.current) return;
          samplePending.current = true;
          setLoadingSample(true);
          setSampleError(null);
          try {
            setSemester(await fetchSample());
          } catch (error) {
            setSampleError((error as Error).message);
          } finally {
            samplePending.current = false;
            setLoadingSample(false);
          }
        },
        canClearSample: clearSampleOnServer !== undefined,
        // Saved first, like removeCourse: the sample only goes once the server took it out.
        clearSample: async () => {
          if (!clearSampleOnServer) return;
          setSemester(await clearSampleOnServer());
        },
        addCourse: (course: Course) => setSemester((current) => current.courses.some((item) => item.id === course.id)
          ? current : { ...current, courses: [...current.courses, course] }),
        // Saved first, so a course only disappears once it was really removed.
        removeCourse: async (courseId: string) => {
          const removed = await leave(semester, courseId);
          setSemester((current) => ({
            ...current,
            courses: current.courses.filter((c) => c.id !== courseId),
            tasks: current.tasks.filter((t) => t.courseId !== courseId && !removed.includes(t.id)),
          }));
        },
        toggleDone: (taskId: string) => {
          const pending = donePending.current.get(taskId);
          if (pending) return pending;
          const task = semester.tasks.find((t) => t.id === taskId);
          if (!task) return Promise.resolve();
          const saving = saveTask(taskId, { done: !task.done }).finally(() => {
            donePending.current.delete(taskId);
          });
          donePending.current.set(taskId, saving);
          return saving;
        },
        // Saved first, so the forecast only changes to what was kept.
        saveTask,
        addTasks: (tasks: Task[]) =>
          setSemester((current) => ({ ...current, tasks: [...current.tasks, ...tasks] })),
        // Saved first, so the forecast only changes to hours that were kept.
        setWeeklyCapacity: async (hours: number) => {
          const kept = await saveCapacity(hours);
          setSemester((current) => ({ ...current, weeklyCapacity: kept }));
        },
        // Saved first, then the week is worked out from the date that was kept.
        setSemesterStartDate: async (date: string) => {
          const kept = await saveStartDate(date);
          setSemester((current) => ({
            ...current,
            semesterStartDate: kept,
            currentWeek: kept === null ? current.currentWeek : currentWeekFrom(kept, new Date(), weeksIn(current)) ?? current.currentWeek,
          }));
        },
        // Saved first too; then the week is worked out again inside the new length.
        setSemesterWeeks: async (weeks: number) => {
          const kept = await saveWeeks(weeks);
          setSemester((current) => ({
            ...current,
            semesterWeeks: kept,
            currentWeek: current.semesterStartDate
              ? currentWeekFrom(current.semesterStartDate, new Date(), kept) ?? Math.min(current.currentWeek, kept)
              : Math.min(current.currentWeek, kept),
          }));
        },
        // Saved first too, so a week's line only moves to hours that were kept.
        setWeekHours: async (week: number, hours: number | null) => {
          const kept = await saveWeek(semester.weekHours ?? [], week, hours);
          setSemester((current) => ({ ...current, weekHours: kept }));
        },
      };
    },
    [semester, saveCapacity, saveStartDate, saveWeeks, persistTask, saveWeek, leave, fetchSample, clearSampleOnServer, loadingSample, sampleError, fromServer]
  );

  return (
    <SemesterContext.Provider value={value}>{children}</SemesterContext.Provider>
  );
}

export function useSemester(): SemesterStore {
  const store = useContext(SemesterContext);
  if (store === null) {
    throw new Error('useSemester must be used inside a SemesterProvider');
  }
  return store;
}
