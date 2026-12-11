/**
 * The fixed set of assignment categories. A category sets the colour and the
 * two-letter tile an assignment carries wherever it appears, so a problem set
 * does not look like an essay from across the room.
 *
 * The set is closed on purpose: if categories were open-ended, colour would
 * stop meaning anything.
 */
export type Category =
  | 'exam'
  | 'project'
  | 'problemSet'
  | 'reading'
  | 'writing'
  | 'homework';

export const CATEGORY_INFO: Record<Category, { label: string; tile: string }> = {
  exam: { label: 'Exam', tile: 'EX' },
  project: { label: 'Project', tile: 'PJ' },
  problemSet: { label: 'Problem set', tile: 'PS' },
  reading: { label: 'Reading', tile: 'RD' },
  writing: { label: 'Writing', tile: 'WR' },
  homework: { label: 'Lab / homework', tile: 'HW' },
};

export function inferCategory(title: string): Category | undefined {
  const text = title.toLowerCase();

  if (/\b(exam|examination|midterm|quiz|test)\b/.test(text)) {
    return 'exam';
  }

  if (/\b(project|presentation|capstone)\b/.test(text)) {
    return 'project';
  }

  if (/\bproblem[\s-]*sets?\b/.test(text)) {
    return 'problemSet';
  }

  if (/\b(reading|readings)\b/.test(text)) {
    return 'reading';
  }

  if (/\b(essay|paper|writing|reflection|report)\b/.test(text)) {
    return 'writing';
  }

  if (/\b(lab|labs|laboratory|homework)\b/.test(text)) {
    return 'homework';
  }

  return undefined;
}

/**
 * The kind an assignment shows: the one it has, or else a guess from its
 * title. The details screen and the lists (This week, Upcoming) all use this,
 * so a tile never reads "HW" on one screen and blank on another (usability
 * test 2). undefined when neither says.
 */
export function categoryOf(task: { category?: Category; title: string }): Category | undefined {
  return task.category ?? inferCategory(task.title);
}
