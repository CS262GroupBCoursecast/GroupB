import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Pressable, Text } from 'react-native';
import { SemesterProvider, useSemester } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';
import { currentWeekFrom } from '../lib/week';

/**
 * #259: the app works out the current week from the semester start date, and
 * keeps it current as the calendar moves.
 */

function Probe() {
  const { semester, setSemesterStartDate } = useSemester();
  return (
    <>
      <Text testID="week">{semester.currentWeek}</Text>
      <Text testID="start">{semester.semesterStartDate ?? 'none'}</Text>
      <Pressable testID="set-start" onPress={() => setSemesterStartDate('2026-09-02')}>
        <Text>Set the start date</Text>
      </Pressable>
    </>
  );
}

describe('the semester start date (#259)', () => {
  it('works out the current week from a date the semester already has', async () => {
    render(
      <SemesterProvider initial={{ ...wallSemester, semesterStartDate: '2026-09-02' }}>
        <Probe />
      </SemesterProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId('week')).toHaveTextContent(String(currentWeekFrom('2026-09-02', new Date())))
    );
    expect(screen.getByTestId('start')).toHaveTextContent('2026-09-02');
  });

  it('keeps the shared week when no date is set', () => {
    render(
      <SemesterProvider initial={wallSemester}>
        <Probe />
      </SemesterProvider>
    );

    expect(screen.getByTestId('start')).toHaveTextContent('none');
    expect(screen.getByTestId('week')).toHaveTextContent('3');
  });

  it('saves a new date and moves the week to the one it implies', async () => {
    render(
      <SemesterProvider initial={wallSemester}>
        <Probe />
      </SemesterProvider>
    );

    fireEvent.press(screen.getByTestId('set-start'));

    await waitFor(() => expect(screen.getByTestId('start')).toHaveTextContent('2026-09-02'));
    expect(screen.getByTestId('week')).toHaveTextContent(String(currentWeekFrom('2026-09-02', new Date())));
  });
});
