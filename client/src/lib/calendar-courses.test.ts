import { courseQuery, groupCalendarRows } from './calendar-courses';

it.each([
  ['CS336-A FA26', 'CS 336'],
  ['CS-336-B FA26', 'CS 336'],
  ['STAT245 B FA26', 'STAT 245'],
  ['Philosophy seminar', 'Philosophy seminar'],
  ['CS3360X', 'CS3360X'],
])('searches the catalog for %s as %s', (label, expected) => {
  expect(courseQuery(label)).toBe(expected);
});
it('groups case/whitespace variations while keeping the original source label', () => {
  const rows = [{ eventId:'a',moodleCourse:'CS336-A FA26' },{ eventId:'b',moodleCourse:' cs336-a   fa26 ' }];
  const groups=groupCalendarRows(rows);expect(groups).toHaveLength(1);
  expect(groups[0].label).toBe('CS336-A FA26');expect(groups[0].rows).toEqual(rows);
});
it('keeps different Moodle sections separate', () => {
  expect(groupCalendarRows([{ eventId:'a',moodleCourse:'CS336-A FA26' },{ eventId:'b',moodleCourse:'CS336-B FA26' }])).toHaveLength(2);
});
it('does not group unrelated events with missing or empty Moodle courses', () => {
  expect(groupCalendarRows([{ eventId:'a',moodleCourse:null },{ eventId:'b',moodleCourse:'' },{ eventId:'c',moodleCourse:'   ' }])).toHaveLength(3);
});
