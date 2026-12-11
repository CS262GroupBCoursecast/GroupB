import { render, screen } from '@testing-library/react-native';
import React from 'react';
import SemesterScreen from '../app/(tabs)/index';
import { fetchSemester } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
// The Forecast tab also asks for a check-in question (#155): none here.
jest.mock('../lib/api', () => ({
  // US-50: Forecast also checks the Moodle calendar; no link here.
  fetchCalendarChanges: jest.fn(async () => null),
  // #156: Forecast also asks for a reminder; none here.
  fetchReminder: jest.fn(async () => null),
  fetchSemester: jest.fn(),
  fetchCheckinQuestion: jest.fn(async () => null),
}));
const mockFetchSemester = jest.mocked(fetchSemester);

// Jest stops any test that runs longer than 5 seconds. The first render of the
// whole screen can pass that when the full suite runs on a busy machine, so
// give these tests more room. Nothing here is slow when it runs normally.
jest.setTimeout(30000);

/**
 * US-02 once the data comes from the server: the hours available are
 * whatever the server says, not a number built into the app. wallSemester has
 * a capacity of 10, which no other source in the app uses.
 */
describe('US-02: weekly capacity comes from the server', () => {
  beforeEach(() => {
    mockFetchSemester.mockReset();
    mockFetchSemester.mockResolvedValue(wallSemester);
  });

  it('states the hours available that the server sent', async () => {
    render(
      <SemesterProvider>
        <SemesterScreen />
      </SemesterProvider>
    );
    // The first render of the whole screen can take over the 1 second default
    // wait on a busy machine, so wait longer here.
    expect(
      await screen.findByTestId('figure-this-week', {}, { timeout: 5000 })
    ).toHaveTextContent(/\/ 10 hrs/);
  });

  it('names that capacity beside the dashed line', async () => {
    render(
      <SemesterProvider>
        <SemesterScreen />
      </SemesterProvider>
    );
    expect(
      await screen.findByText('Dashed line: 10 hours a week, for every week', {}, { timeout: 5000 })
    ).toBeTruthy();
  });
});
