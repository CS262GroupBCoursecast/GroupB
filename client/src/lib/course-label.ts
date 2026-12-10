import { Course } from './types';

/** A code or name with case, spaces and punctuation taken out, for comparing. */
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * A course's own name, or null when it has none. A course made without a name
 * is saved with its code as the name (#319), so a name that is only the code
 * again ("CS 112", "cs112", "CS-112") counts as none. Usability test 2 found
 * screens reading "CS 112 · CS 112".
 */
export function courseName(course: Pick<Course, 'code' | 'name'>): string | null {
  const name = course.name.trim();
  return name === '' || plain(name) === plain(course.code) ? null : name;
}

/** "THTR 203 · Acting", or just "CS 112" when the course has no name of its own. */
export function courseLabel(course: Pick<Course, 'code' | 'name'>): string {
  const name = courseName(course);
  return name === null ? course.code : `${course.code} · ${name}`;
}
