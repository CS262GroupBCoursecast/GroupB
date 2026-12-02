import { semester as sample } from '../data/semester';
import type { Semester } from './types';

const SAMPLE_TASK_IDS = new Set(sample.tasks.map((task) => task.id));

/**
 * True while the semester holds any of the sample's tasks (#262). The
 * student's own tasks get "<course>-syl-N" ids, so they never match one.
 */
export function hasSample(semester: Semester): boolean {
  return semester.tasks.some((task) => SAMPLE_TASK_IDS.has(task.id));
}
