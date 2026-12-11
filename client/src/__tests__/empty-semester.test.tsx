import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Forecast from '../app/(tabs)/index';
import Week from '../app/(tabs)/week';
import Courses from '../app/(tabs)/courses';
import Syllabus from '../app/syllabus';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

const mockFetch = jest.fn();
const originalFetch = globalThis.fetch;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
const empty = { ...wallSemester, courses: [], tasks: [] };
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
beforeEach(() => { globalThis.fetch = mockFetch; mockFetch.mockReset(); mockPush.mockReset(); });
afterAll(() => { globalThis.fetch = originalFetch; });

it.each([Forecast, Week, Courses])('gives an empty tab a useful next step', async (Screen) => {
  mockFetch.mockResolvedValue(reply(200, empty));
  render(<SemesterProvider><Screen /></SemesterProvider>);
  expect(await screen.findByTestId('empty-try-sample')).toBeTruthy();
  expect(screen.getByRole('button', { name: /^Try a sample semester\./ })).toBeTruthy();
  expect(screen.queryByTestId('week-hours')).toBeNull();
});
it('loads the sample into all tabs and prevents repeated taps while waiting', async () => {
  let finish!: (value: unknown) => void;
  mockFetch.mockResolvedValueOnce(reply(200, empty)).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  render(<SemesterProvider><Forecast /><Week /><Courses /></SemesterProvider>);
  const buttons = await screen.findAllByRole('button', { name: /^Try a sample semester\./ });
  fireEvent.press(buttons[0]);
  expect(screen.getAllByRole('button', { name: /^Loading sample semester\./ }).every((button) => button.props.accessibilityState.disabled)).toBe(true);
  fireEvent.press(screen.getAllByRole('button', { name: /^Loading sample semester\./ })[1]);
  expect(mockFetch).toHaveBeenCalledTimes(2);
  expect(screen.getAllByRole('button', { name: /^Add a course\./ }).every((button) => button.props.accessibilityState.disabled)).toBe(true);
  await act(async () => finish(reply(201, wallSemester)));
  expect(screen.queryByTestId('empty-try-sample')).toBeNull();
  expect(screen.getAllByText('CS 262').length).toBeGreaterThan(0);
});
it('shows the existing semester after a conflict', async () => {
  mockFetch.mockResolvedValueOnce(reply(200, empty)).mockResolvedValueOnce(reply(409, {})).mockResolvedValueOnce(reply(200, wallSemester));
  render(<SemesterProvider><Courses /></SemesterProvider>);
  fireEvent.press(await screen.findByRole('button', { name: /^Try a sample semester\./ }));
  expect(await screen.findByTestId('course-c1')).toBeTruthy();
  expect(screen.queryByTestId('empty-try-sample')).toBeNull();
});
it('stays empty after a refusal and allows another try', async () => {
  mockFetch.mockResolvedValueOnce(reply(200, empty)).mockResolvedValueOnce(reply(503, { error: 'Please try again later.' })).mockResolvedValueOnce(reply(201, wallSemester));
  render(<SemesterProvider><Courses /></SemesterProvider>);
  fireEvent.press(await screen.findByRole('button', { name: /^Try a sample semester\./ }));
  expect(await screen.findByText('Please try again later.')).toBeTruthy();
  expect(screen.getByTestId('empty-try-sample')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: /^Try a sample semester\./ }));
  expect(await screen.findByTestId('course-c1')).toBeTruthy();
});
it('starts with inline course search before showing the syllabus picker', () => {
  render(<SemesterProvider initial={empty}><Syllabus /></SemesterProvider>);
  expect(screen.getByRole('header', { name: 'Step 1 of 2: Your course' })).toBeTruthy();
  expect(screen.getByLabelText('Search courses')).toBeTruthy();
  expect(screen.queryByTestId('syllabus-input')).toBeNull();
  expect(mockPush).not.toHaveBeenCalled();
  expect(mockFetch).not.toHaveBeenCalled();
});
it('keeps fixture mode on the device', () => {
  render(<SemesterProvider initial={empty}><Courses /></SemesterProvider>);
  expect(screen.queryByRole('button', { name: /^Try a sample semester\./ })).toBeNull();
  expect(mockFetch).not.toHaveBeenCalled();
});

it('opens Add a course from an empty Courses tab beside the sample action', async () => {
  mockFetch.mockResolvedValue(reply(200, empty));
  render(<SemesterProvider><Courses /></SemesterProvider>);
  fireEvent.press(await screen.findByRole('button', { name: /^Add a course\./ }));
  expect(mockPush).toHaveBeenCalledWith('/add-course');
  expect(screen.getByRole('button', { name: /^Try a sample semester\./ })).toBeTruthy();
});
it.each([Courses, Syllabus])('hides course creation in an empty fixture screen', (Screen) => {
  process.env.EXPO_PUBLIC_USE_FIXTURE = '1';
  try {
    render(<SemesterProvider initial={empty}><Screen /></SemesterProvider>);
    expect(screen.queryByRole('button', { name: /^Add a course/ })).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  } finally {
    delete process.env.EXPO_PUBLIC_USE_FIXTURE;
  }
});


it('explains Forecast even when there are no courses', () => {
  render(<SemesterProvider initial={empty}><Forecast /></SemesterProvider>);
  expect(screen.getByText(/Forecast adds up the hours each week needs/)).toBeTruthy();
});

describe('empty semester starting options (#279)', () => {
  it.each([Forecast, Week, Courses])(
    'offers Moodle calendar and syllabus navigation',
    async (Screen) => {
      mockFetch.mockResolvedValue(reply(200, empty));

      render(
        <SemesterProvider>
          <Screen />
        </SemesterProvider>
      );

      fireEvent.press(
        await screen.findByRole('button', {
          name: /^Link Moodle calendar\./,
        })
      );

      expect(mockPush).toHaveBeenCalledWith('/calendar-link');

      fireEvent.press(
        screen.getByRole('button', {
          name: /^Add a syllabus\./,
        })
      );

      expect(mockPush).toHaveBeenCalledWith('/syllabus');

      expect(
        screen.getByRole('button', { name: /^Add a course\./ })
      ).toBeTruthy();

      expect(
        screen.getByRole('button', {
          name: /^Try a sample semester\./,
        })
      ).toBeTruthy();
    }
  );

  it('hides server-dependent options in fixture mode', () => {
    const previous = process.env.EXPO_PUBLIC_USE_FIXTURE;
    process.env.EXPO_PUBLIC_USE_FIXTURE = '1';

    try {
      render(
        <SemesterProvider initial={empty}>
          <Courses />
        </SemesterProvider>
      );

      expect(screen.queryByRole('button', {
        name: /^Link Moodle calendar/,
      })).toBeNull();

      expect(screen.queryByRole('button', {
        name: /^Add a syllabus/,
      })).toBeNull();

      expect(mockFetch).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) {
        delete process.env.EXPO_PUBLIC_USE_FIXTURE;
      } else {
        process.env.EXPO_PUBLIC_USE_FIXTURE = previous;
      }
    }
  });
});
