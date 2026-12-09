import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { BusyBars, BusyLabel, BusyPanel, SAVED_MS, SavedNote, useSavedFlash } from '../components/Busy';

/** The bars are hidden from screen readers; the words beside them say what is happening. */
const hidden = { includeHiddenElements: true };

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('BusyPanel (#264, #308)', () => {
  it('shows five loading bars and an accessible busy indicator', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    render(<BusyPanel testID="syllabus-loading" message="Reading your syllabus." />);

    await act(async () => {});

    const indicator = screen.getByTestId('syllabus-loading');

    expect(indicator.props.accessibilityRole).toBe('progressbar');
    expect(indicator.props.accessibilityState.busy).toBe(true);
    expect(indicator.props.accessibilityLabel).toBe('Reading your syllabus.');
    expect(screen.getByText('Reading your syllabus.')).toBeTruthy();

    for (let index = 0; index < 5; index++) {
      expect(screen.getByTestId(`syllabus-loading-bars-bar-${index}`, hidden))
        .toBeTruthy();
    }
  });
});

describe('BusyBars (#308)', () => {
  it('does not start an animation when reduced motion is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    const loop = jest.spyOn(Animated, 'loop');

    render(<BusyBars testID="bars" />);

    await act(async () => {});

    expect(loop).not.toHaveBeenCalled();
    expect(screen.getByTestId('bars', hidden)).toBeTruthy();
  });

  it('starts the animation and stops it when unmounted', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);

    const start = jest.fn();
    const stop = jest.fn();

    jest.spyOn(Animated, 'loop').mockReturnValue({
      start,
      stop,
      reset: jest.fn(),
    });

    const result = render(<BusyBars testID="bars" />);

    await act(async () => {});

    expect(start).toHaveBeenCalled();

    result.unmount();

    expect(stop).toHaveBeenCalled();
  });

  it('stops moving when Reduce Motion is turned on while it shows', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    let changed: (enabled: boolean) => void = () => {};
    jest.spyOn(AccessibilityInfo, 'addEventListener')
      .mockImplementation((_event, handler) => {
        changed = handler as (enabled: boolean) => void;
        return { remove: jest.fn() } as never;
      });

    const stop = jest.fn();
    jest.spyOn(Animated, 'loop').mockReturnValue({ start: jest.fn(), stop, reset: jest.fn() });

    render(<BusyBars testID="bars" />);
    await act(async () => {});
    expect(stop).not.toHaveBeenCalled();

    act(() => changed(true));

    expect(stop).toHaveBeenCalled();
  });

  it('draws three small bars in the colour it is given', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(true);

    render(<BusyBars size="small" testID="bars" color="#123456" />);
    await act(async () => {});

    expect(screen.getByTestId('bars-bar-2', hidden)).toBeTruthy();
    expect(screen.queryByTestId('bars-bar-3', hidden)).toBeNull();
    expect(screen.getByTestId('bars-bar-0', hidden)).toHaveStyle({ backgroundColor: '#123456' });
  });
});

describe('BusyLabel (#308)', () => {
  it('shows only the label when not busy', () => {
    render(<BusyLabel busy={false} label="Save" busyLabel="Saving…" testID="bars" />);

    expect(screen.getByText('Save')).toBeTruthy();
    expect(screen.queryByText('Saving…')).toBeNull();
    expect(screen.queryByTestId('bars', hidden)).toBeNull();
  });

  it('shows the busy words with moving bars in the text colour', async () => {
    render(
      <BusyLabel busy label="Save" busyLabel="Saving…" testID="bars" style={{ color: '#ABCDEF' }} />
    );
    await act(async () => {});

    expect(screen.getByText('Saving…')).toBeTruthy();
    expect(screen.queryByText('Save')).toBeNull();
    expect(screen.getByTestId('bars-bar-0', hidden)).toHaveStyle({ backgroundColor: '#ABCDEF' });
  });
});

describe('SavedNote and useSavedFlash (#308)', () => {
  function Saver() {
    const [saved, markSaved] = useSavedFlash();
    return (
      <>
        <Text onPress={markSaved}>Save</Text>
        {saved && <SavedNote testID="saved" />}
      </>
    );
  }

  it('shows Saved for a moment, and saving again restarts the time', () => {
    jest.useFakeTimers();
    render(<Saver />);
    expect(screen.queryByTestId('saved')).toBeNull();

    act(() => screen.getByText('Save').props.onPress());
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.getByTestId('saved').props.accessibilityLiveRegion).toBe('polite');

    act(() => jest.advanceTimersByTime(SAVED_MS - 500));
    act(() => screen.getByText('Save').props.onPress());
    act(() => jest.advanceTimersByTime(SAVED_MS - 500));
    expect(screen.getByTestId('saved')).toBeTruthy();

    act(() => jest.advanceTimersByTime(500));
    expect(screen.queryByTestId('saved')).toBeNull();
  });

  it('does not update after it is gone', () => {
    jest.useFakeTimers();
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const result = render(<Saver />);

    act(() => screen.getByText('Save').props.onPress());
    result.unmount();
    act(() => jest.advanceTimersByTime(SAVED_MS));

    expect(error).not.toHaveBeenCalled();
  });
});
