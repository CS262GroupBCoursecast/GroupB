import { inferCategory } from './categories';

describe('assignment category inference', () => {
  it.each([
    ['Midterm 1', 'exam'],
    ['Final Exam', 'exam'],
    ['Quiz 2', 'exam'],
    ['Final Project', 'project'],
    ['Problem Set 3', 'problemSet'],
    ['Problem-set 4', 'problemSet'],
    ['Chapter 5 Reading', 'reading'],
    ['Research Paper', 'writing'],
    ['Essay 2', 'writing'],
    ['Lab 4', 'homework'],
    ['Homework 3', 'homework'],
    ['FINAL EXAM', 'exam'],
  ])('recognizes %s as %s', (title, expected) => {
    expect(inferCategory(title)).toBe(expected);
  });

  it.each([
    'Assignment 1',
    'Activity 2',
    'Contest',
    'Collaborative work',
    '',
  ])('does not guess a category for "%s"', (title) => {
    expect(inferCategory(title)).toBeUndefined();
  });
});
