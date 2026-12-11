import { courseLabel, courseName } from './course-label';

/**
 * Usability test 2: a course saved without a name gets its code as the name
 * (#319), so screens read "CS 112 · CS 112". The code is now shown once.
 */
const course = (code: string, name: string) => ({ id: 'c', code, name, attendance: null });

describe('courseName', () => {
  it('gives the name when the course has its own', () => {
    expect(courseName(course('CS 262', 'Software Engineering'))).toBe('Software Engineering');
  });

  it.each([
    ['the code itself', 'CS 112', 'CS 112'],
    ['the code in other case and spacing', 'CS 112', 'cs112'],
    ['a dash instead of a space', 'THTR 203', 'THTR-203'],
    ['nothing', 'CS 112', ''],
    ['only spaces', 'CS 112', '   '],
  ])('is null when the name is %s', (_case, code, name) => {
    expect(courseName(course(code, name))).toBeNull();
  });

  it('trims the name', () => {
    expect(courseName(course('THTR 203', '  Acting '))).toBe('Acting');
  });
});

describe('courseLabel', () => {
  it('joins the code and name', () => {
    expect(courseLabel(course('THTR 203', 'Acting'))).toBe('THTR 203 · Acting');
  });

  it('is just the code when there is no name of its own', () => {
    expect(courseLabel(course('CS 112', 'CS 112'))).toBe('CS 112');
  });
});
