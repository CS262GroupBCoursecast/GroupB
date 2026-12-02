import { semester as sample } from './semester';
import type { Store } from './store';

const SAMPLE_TASK_IDS = new Set(sample.tasks.map(task => task.id));
const SAMPLE_COURSE_IDS = new Set(sample.courses.map(course => course.id));

/**
 * Takes the sample semester back out of a student's account (#262).
 *
 * Only the sample's own tasks go: the student's own tasks get "<course>-syl-N"
 * ids (task-ids.ts, add_student_tasks), so they never match a sample id. A
 * sample course is left as well, unless the student added their own work to
 * it; then only its sample tasks go and the course stays.
 *
 * Returns false when the account holds no sample tasks. Not one transaction:
 * if it stops halfway, calling it again finishes the job.
 */
export async function clearSample(store: Store, userId: string): Promise<boolean> {
  const tasks = await store.listTasks(userId, {});
  const sampleTasks = tasks.filter(task => SAMPLE_TASK_IDS.has(task.id));
  if (sampleTasks.length === 0) return false;

  for (const course of await store.listCourses(userId)) {
    if (!SAMPLE_COURSE_IDS.has(course.id)) continue;
    const ownWork = tasks.some(task => task.courseId === course.id && !SAMPLE_TASK_IDS.has(task.id));
    if (ownWork) {
      for (const task of sampleTasks.filter(t => t.courseId === course.id)) await store.deleteTask(userId, task.id);
    } else {
      await store.leaveCourse(userId, course.id);
    }
  }
  return true;
}
