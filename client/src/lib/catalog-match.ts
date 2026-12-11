import { useEffect, useState } from 'react';
import { CatalogCourse, enrollInCourse, searchCatalog } from './api';
import { Course } from './types';

const sameCode = (a: string, b: string) => a.replace(/[\s-]+/g, '').toUpperCase() === b.replace(/[\s-]+/g, '').toUpperCase();

/**
 * #318: the one catalog course with exactly this code, so a choice can say
 * "Join CS 262" and join in one tap. Null while looking, when there is none
 * or several, or when the catalog cannot be searched; the caller then
 * offers "Add CS 262", which opens the search.
 */
export function useCatalogMatch(code: string | null): CatalogCourse | null {
  const [match, setMatch] = useState<{ code: string; course: CatalogCourse } | null>(null);
  useEffect(() => {
    if (!code) return;
    let current = true;
    searchCatalog(code)
      .then((found) => {
        const exact = (found ?? []).filter((course) => sameCode(course.code, code));
        if (current && exact.length === 1) setMatch({ code, course: exact[0] });
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [code]);
  return code && match?.code === code ? match.course : null;
}

/** Joins a catalog course, or uses it as it is when the student already has it. */
export async function joinCatalogCourse(course: CatalogCourse): Promise<Course> {
  if (course.enrolled) {
    const { enrolled: _enrolled, ...mine } = course;
    return mine;
  }
  return enrollInCourse(course.id);
}
