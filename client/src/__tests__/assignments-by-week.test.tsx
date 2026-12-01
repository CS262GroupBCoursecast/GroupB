import { fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';
import SemesterScreen from '../app/(tabs)/index';
import { Semester } from '../lib/types';
import { SemesterProvider } from '../state/semester-store';
import { theme } from '../theme';
import { wallSemester } from '../testing/fixtures';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

beforeEach(() => mockPush.mockReset());

function renderSemester(semester: Semester = wallSemester) {
  return render(
    <SemesterProvider initial={semester}>
      <SemesterScreen />
    </SemesterProvider>
  );
}

const detail = () => within(screen.getByTestId('week-detail'));

describe('US-25 (visual depiction): where assignments fall on which weeks', () => {
  // Option A (#96): the week's detail is behind a tap, so Forecast starts uncluttered.
  it('shows no week detail until a bar is tapped', () => {
    renderSemester();
    expect(screen.queryByTestId('week-detail')).toBeNull();
  });

  it('closes the week detail when the same bar is tapped again', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-3'));
    expect(screen.getByTestId('week-detail')).toHaveTextContent(/Week 3 · 0 hours/);

    fireEvent.press(screen.getByTestId('week-bar-3'));
    expect(screen.queryByTestId('week-detail')).toBeNull();
  });

  it('shows the assignments behind a week when its bar is tapped', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-6'));

    expect(detail().getByText('Big project')).toBeTruthy();
    expect(detail().getByText('Midterm')).toBeTruthy();
  });

  it('gives the hours each assignment adds to that week, biggest first', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-6'));

    const rows = detail().getAllByText(/ hrs$/).map((node) => node.props.children);
    expect(rows).toEqual(['10 hrs', '8 hrs']);
  });

  it('adds up to the height of the bar it came from', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-6'));
    expect(screen.getByTestId('week-detail')).toHaveTextContent(/Week 6 · 18 hours/);
  });

  it('shows a spread-out assignment in every week it covers', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-5'));
    expect(detail().getByText('Big project')).toBeTruthy();
  });

  it('shows half hours so the parts still add up to the week', () => {
    renderSemester({
      ...wallSemester,
      tasks: [
        { id: 'a', courseId: 'c1', title: 'Odd one', dueWeek: 4, estimatedHours: 9, spreadWeeks: 2, done: false },
      ],
    });
    fireEvent.press(screen.getByTestId('week-bar-4'));
    expect(detail().getByText('4.5 hrs')).toBeTruthy();
  });

  it('names the course of each assignment', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-7'));
    expect(detail().getByText('CS 262')).toBeTruthy();
  });

  it('says there is no work in an empty week (US-43 wording, not "lands")', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-12'));
    expect(screen.getByTestId('week-detail')).toHaveTextContent(/No work in week 12\./);
  });

  // TJ's bug list: work with no estimate showed on This week but vanished from
  // the week it is due on Forecast.
  it('lists work with no estimate in the week it is due, saying it has no estimate yet', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-3'));
    expect(detail().getByText('Discussion post')).toBeTruthy();
    expect(detail().getByText('No estimate yet')).toBeTruthy();
    // It adds nothing to the week's hours.
    expect(screen.getByTestId('week-detail')).toHaveTextContent(/Week 3 · 0 hours/);
    expect(screen.getByTestId('week-detail')).not.toHaveTextContent(/No work in week 3/);
  });

  // TJ's bug list and the usability test (30 Nov): assignments more than a week
  // ahead could be seen here but not opened, so most of them could not be edited.
  it('opens an assignment\'s details from the week it is in', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-7'));
    fireEvent.press(detail().getByRole('button', { name: /Paper, CS 262/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: 'paper' } });
  });

  it('opens work with no estimate from its week too', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-3'));
    fireEvent.press(detail().getByRole('button', { name: /Discussion post, CS 262/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/task/[id]', params: { id: 'post' } });
  });

  it('leaves out finished work', () => {
    renderSemester();
    fireEvent.press(screen.getByTestId('week-bar-5'));
    expect(detail().queryByText('Old quiz')).toBeNull();
  });

  it('outlines the selected week instead of the current one', () => {
    renderSemester();
    expect(screen.getByTestId('week-bar-3')).toHaveStyle({ borderColor: theme.ink });

    fireEvent.press(screen.getByTestId('week-bar-6'));

    expect(screen.getByTestId('week-bar-6')).toHaveStyle({ borderColor: theme.ink });
    expect(screen.getByTestId('week-bar-3')).not.toHaveStyle({ borderColor: theme.ink });
  });
});
