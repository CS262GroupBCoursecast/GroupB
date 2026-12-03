import { render, screen, within } from '@testing-library/react-native';
import React from 'react';
import { CourseCards } from '../components/CourseCards';
import { SpikeNotice } from '../components/SpikeNotice';
import { courseSpikes, upcomingSpikes } from '../lib/difficulty';
import { wallSemester } from '../testing/fixtures';
import { StyleSheet, View } from 'react-native';
import { theme } from '../theme';

const summaries = courseSpikes(wallSemester);
const notices = upcomingSpikes(summaries, wallSemester.currentWeek);

describe('SpikeNotice', () => {
  it('shows the week, the course and its hours out of capacity', () => {
    render(<SpikeNotice notices={notices} capacity={wallSemester.weeklyCapacity} />);
    const notice = within(screen.getByTestId('spike-notice-c1-5'));
    expect(notice.getByText('5')).toBeTruthy();
    expect(notice.getByText('CS 262')).toBeTruthy();
    expect(notice.getByText('10 of your 10 hours set aside outside class')).toBeTruthy();
  });

  it('says it in words for screen readers, not colour alone', () => {
    render(<SpikeNotice notices={notices} capacity={wallSemester.weeklyCapacity} />);
    expect(
      screen.getByLabelText('CS 262 busiest week, week 5, 10 of your 10 hours set aside outside class')
    ).toBeTruthy();
  });

  it('renders nothing when there are no upcoming spikes', () => {
    render(<SpikeNotice notices={[]} capacity={wallSemester.weeklyCapacity} />);
    expect(screen.queryByTestId('spike-notices')).toBeNull();
  });
});

describe('CourseCards', () => {
  it('uses the accent for a course spike even when 4 hours fit within 10 hours set aside outside class', () => {
    const semester = { ...wallSemester, tasks: [{ id: 'small', courseId: 'c1', title: 'Paper', dueWeek: 5, estimatedHours: 4, done: false }] };
    render(<CourseCards semester={semester} summaries={courseSpikes(semester)} />);
    const bars = within(screen.getByTestId('course-c1')).UNSAFE_getAllByType(View)
      .filter((v) => StyleSheet.flatten(v.props.style)?.borderRadius === 2);
    expect(bars).toHaveLength(15);
    expect(StyleSheet.flatten(bars[4].props.style).backgroundColor).toBe(theme.accent);
    bars.forEach((bar, index) => {
      expect(StyleSheet.flatten(bar.props.style).backgroundColor).not.toBe(theme.heavy);
      if (index !== 4) expect(StyleSheet.flatten(bar.props.style).backgroundColor).toBe(theme.rule);
    });
    expect(screen.getByText(/Busiest in week 5/)).toBeTruthy();
  });

  it('gives each course its peak week and hours', () => {
    render(<CourseCards semester={wallSemester} summaries={summaries} />);
    expect(within(screen.getByTestId('course-c1')).getByText(/Busiest in weeks 5, 6 and 7/)).toBeTruthy();
    expect(within(screen.getByTestId('course-c2')).getByText(/Busiest in week 6/)).toBeTruthy();
  });

  it('lists the heavy weeks in words and labels, not colour alone', () => {
    render(<CourseCards semester={wallSemester} summaries={summaries} />);
    expect(screen.getByText(/weeks 5, 6 and 7/)).toBeTruthy();
    expect(screen.getByLabelText(/CS 262 is busiest in weeks 5, 6 and 7/)).toBeTruthy();
  });

  it('says so for a course with no heavy weeks', () => {
    render(
      <CourseCards
        semester={{ ...wallSemester, tasks: [] }}
        summaries={courseSpikes({ ...wallSemester, tasks: [] })}
      />
    );
    expect(within(screen.getByTestId('course-c1')).getByText('No standout weeks')).toBeTruthy();
  });
});
