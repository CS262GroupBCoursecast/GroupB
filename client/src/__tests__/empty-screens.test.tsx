import { fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import Courses from '../app/(tabs)/courses';
import Forecast from '../app/(tabs)/index';
import Week from '../app/(tabs)/week';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * #316: an empty Forecast, This week or Courses shows what the screen is for
 * (a small example picture, a headline and one sentence) and the ways to
 * start as the welcome's tiles (#307): Link Moodle calendar first and filled,
 * then Add a course, Add a syllabus and Try a sample semester.
 */

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

const empty = { ...wallSemester, courses: [], tasks: [] };
// From the server, like a new student, so Try a sample semester is offered.
const mockFetch = jest.fn();
const originalFetch = globalThis.fetch;
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  mockPush.mockReset();
  globalThis.fetch = mockFetch;
  mockFetch.mockReset().mockResolvedValue(reply(200, empty));
});
afterAll(() => { globalThis.fetch = originalFetch; });

const screens = [
  {
    name: 'Forecast', Screen: Forecast, example: 'forecast-sketch',
    headline: 'See your heavy weeks coming',
    message: 'Forecast adds up the hours each week needs and shows which weeks need more than you set aside.',
  },
  {
    name: 'This week', Screen: Week, example: 'week-sketch',
    headline: 'Know what to start first',
    message: 'This week lists your work in the order to start it, with the hours each one takes.',
  },
  {
    name: 'Courses', Screen: Courses, example: 'courses-sketch',
    headline: 'All your courses in one place',
    message: 'Courses shows each class with its assignments and its busiest week.',
  },
];

const renderEmpty = async (Screen: React.ComponentType) => {
  render(<SemesterProvider><Screen /></SemesterProvider>);
  await screen.findByTestId('empty-try-sample');
};

describe.each(screens)('the empty $name screen', ({ Screen, example, headline, message }) => {
  it('says what the screen is for, with a headline of its own', async () => {
    await renderEmpty(Screen);
    expect(screen.getByRole('header', { name: headline })).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByText('No courses yet')).toBeNull();
  });

  it('shows an example picture, marked as an example and hidden from screen readers', async () => {
    await renderEmpty(Screen);
    const picture = screen.getByTestId(example, { includeHiddenElements: true });
    expect(within(picture).getByText('Example', { includeHiddenElements: true })).toBeTruthy();
    expect(picture.props.accessibilityElementsHidden).toBe(true);
    expect(picture.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('offers the ways to start as tiles, the fastest first', async () => {
    await renderEmpty(Screen);
    const tiles = screen.getAllByRole('button').filter((button) => /^empty-/.test(button.props.testID ?? ''));
    expect(tiles.map((tile) => tile.props.testID)).toEqual([
      'empty-link-calendar', 'empty-add-course', 'empty-add-syllabus', 'empty-try-sample',
    ]);
    expect(screen.getByTestId('empty-link-calendar')).toHaveTextContent(/Fastest/);
    expect(screen.getByRole('button', { name: 'Link Moodle calendar. Every course and due date comes in for you.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a course. Start with the course code' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a syllabus. A PDF or pasted text for one course' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try a sample semester. Look around first. Clear it any time.' })).toBeTruthy();
  });

  it('opens the right screen from each tile', async () => {
    await renderEmpty(Screen);
    fireEvent.press(screen.getByTestId('empty-link-calendar'));
    fireEvent.press(screen.getByTestId('empty-add-course'));
    fireEvent.press(screen.getByTestId('empty-add-syllabus'));
    expect(mockPush.mock.calls).toEqual([['/calendar-link'], ['/add-course'], ['/syllabus']]);
  });
});
