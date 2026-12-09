import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated } from 'react-native';
import { SyllabusLoading } from '../components/SyllabusLoading';

afterEach(() => {
  jest.restoreAllMocks();
});

it('shows five loading bars and an accessible busy indicator', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);

  render(<SyllabusLoading message="Reading your syllabus." />);

  await act(async () => {});

  const indicator = screen.getByTestId('syllabus-loading');

  expect(indicator.props.accessibilityRole).toBe('progressbar');
  expect(indicator.props.accessibilityState.busy).toBe(true);
  expect(indicator.props.accessibilityLabel).toBe('Reading your syllabus.');

  for (let index = 0; index < 5; index++) {
    expect(screen.getByTestId(`syllabus-loading-bar-${index}`))
      .toBeTruthy();
  }
});

it('does not start an animation when reduced motion is enabled', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);

  const loop = jest.spyOn(Animated, 'loop');

  render(<SyllabusLoading message="Reading your syllabus." />);

  await act(async () => {});

  expect(loop).not.toHaveBeenCalled();
  expect(screen.getByTestId('syllabus-loading')).toBeTruthy();
});

it('starts animation and stops it when unmounted', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);

  const start = jest.fn();
  const stop = jest.fn();

  jest.spyOn(Animated, 'loop').mockReturnValue({
    start,
    stop,
    reset: jest.fn(),
  });

  const result = render(
    <SyllabusLoading message="Reading your syllabus." />
  );

  await act(async () => {});

  expect(start).toHaveBeenCalled();

  result.unmount();

  expect(stop).toHaveBeenCalled();
});
