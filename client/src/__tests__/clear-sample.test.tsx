import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';
import CoursesScreen from '../app/(tabs)/courses';
import { semester as sample } from '../data/semester';
import { clearSampleSemester, fetchSemester } from '../lib/api';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';

/**
 * Leaving the sample semester (#262; phone review, 1 Dec 2026: "how do I
 * exit the sample semester?"). The sample used to stay in the account for
 * good, unless the student removed every course by hand.
 */

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../lib/api', () => ({
  ...jest.requireActual('../lib/api'),
  clearSampleSemester: jest.fn(),
  fetchSemester: jest.fn(),
}));
const mockClear = jest.mocked(clearSampleSemester);
const mockFetchSemester = jest.mocked(fetchSemester);

jest.setTimeout(30000);

const emptied = { ...sample, courses: [], tasks: [] };

/** Answers the confirmation the way the student would. */
function answer(choice: 'Clear sample' | 'Cancel') {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((b) => b.text === choice)?.onPress?.();
  });
}

async function renderFromServer(semester = sample) {
  mockFetchSemester.mockResolvedValue(semester);
  render(
    <SemesterProvider>
      <CoursesScreen />
    </SemesterProvider>
  );
  await act(async () => {});
}

beforeEach(() => {
  mockClear.mockReset();
  jest.restoreAllMocks();
});

describe('Leaving the sample semester', () => {
  it('says the semester is the sample and offers Clear sample', async () => {
    await renderFromServer();
    expect(screen.getByText(/This is a sample semester/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear sample' })).toBeTruthy();
  });

  it('asks first, saying the student’s own work stays', async () => {
    const alert = answer('Cancel');
    await renderFromServer();
    fireEvent.press(screen.getByRole('button', { name: 'Clear sample' }));
    expect(alert).toHaveBeenCalledWith(
      'Clear the sample semester?',
      expect.stringMatching(/Anything you added yourself stays/),
      expect.arrayContaining([
        expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
        expect.objectContaining({ text: 'Clear sample', style: 'destructive' }),
      ])
    );
    expect(mockClear).not.toHaveBeenCalled();
    expect(screen.getByTestId('sample-banner')).toBeTruthy();
  });

  it('clears it on the server, then shows the empty start screen', async () => {
    mockClear.mockResolvedValue(emptied);
    answer('Clear sample');
    await renderFromServer();
    fireEvent.press(screen.getByRole('button', { name: 'Clear sample' }));
    await act(async () => {});
    expect(mockClear).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('sample-banner')).toBeNull();
    expect(screen.getByTestId('empty-try-sample')).toBeTruthy();
  });

  it('keeps the sample and says why when the server could not clear it', async () => {
    mockClear.mockRejectedValue(new Error('Could not reach the server'));
    answer('Clear sample');
    await renderFromServer();
    fireEvent.press(screen.getByRole('button', { name: 'Clear sample' }));
    await act(async () => {});
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server');
    expect(screen.getByTestId('sample-banner')).toBeTruthy();
  });

  it('shows nothing for a semester the student built', async () => {
    await renderFromServer(wallSemester);
    expect(screen.queryByTestId('sample-banner')).toBeNull();
  });

  it('shows nothing without a server, where the sample is all there is', () => {
    render(
      <SemesterProvider initial={sample}>
        <CoursesScreen />
      </SemesterProvider>
    );
    expect(screen.queryByTestId('sample-banner')).toBeNull();
  });
});
