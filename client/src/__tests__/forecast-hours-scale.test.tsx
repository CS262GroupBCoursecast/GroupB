import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { AccessibilityInfo, Platform, ScrollView, StyleSheet } from 'react-native';
import Forecast from '../app/(tabs)/index';
import WeekScreen from '../app/(tabs)/week';
import { SpikeNotice } from '../components/SpikeNotice';
import { WeekFigures } from '../components/WeekFigures';
import { WeekHoursEditor } from '../components/WeekHoursEditor';
import { WeekStrip } from '../components/WeekStrip';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';
import { theme } from '../theme';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe('Forecast hours scale (#241)', () => {
  it.each([
    [10, [0, 5, 10]],
    [20, [0, 5, 10, 15, 20]],
    [27, [0, 10, 20]],
    [30, [0, 10, 20, 30]],
  ])('uses round ticks without changing the actual peak %s scale', (peak, ticks) => {
    render(<WeekStrip loads={[{ week: 1, hours: peak }]} capacity={5} currentWeek={1}
      selectedWeek={1} wallWeek={null} onSelectWeek={jest.fn()} />);
    expect(screen.getByTestId('hours-scale', { includeHiddenElements: true }).props.accessible).toBe(false);
    expect(screen.getByTestId('hours-scale', { includeHiddenElements: true }).props.importantForAccessibility).toBe('no-hide-descendants');
    for (const tick of ticks) {
      expect(screen.getByTestId(`hours-tick-${tick}`, { includeHiddenElements: true })).toHaveTextContent(tick === 0 ? '0' : `${tick} h`);
      expect(screen.getByTestId(`hours-grid-${tick}`)).toHaveStyle({ bottom: tick / peak * 140, height: 0.5 });
    }
    expect(screen.getByTestId('week-bar-1')).toHaveStyle({ height: 140 });
    expect(screen.queryByTestId(`hours-grid-${ticks[ticks.length - 1] + (peak <= 20 ? 5 : 10)}`)).toBeNull();
  });

  it('keeps stepped capacity dashes above bars without blocking taps', () => {
    const select = jest.fn();
    render(<WeekStrip loads={[{ week: 1, hours: 9 }, { week: 2, hours: 30 }]}
      capacity={15} capacityOf={(week) => week === 1 ? 5 : 15}
      currentWeek={1} selectedWeek={1} wallWeek={2} onSelectWeek={select} />);
    const line = screen.getByTestId('capacity-line-1');
    expect(line.props.pointerEvents).toBe('none');
    expect(line).toHaveStyle({ bottom: 5 / 30 * 140, zIndex: 2, elevation: 2 });
    expect(StyleSheet.flatten(line.props.style).borderTopWidth).toBeUndefined();
    // #354: week 1 has its own hours, so its line is the accent colour with its number; week 2's is the dashed line.
    expect(screen.getByTestId('capacity-dash-1-0')).toHaveStyle({ height: 2, backgroundColor: theme.accent });
    expect(screen.getByTestId('capacity-dash-2-0')).toHaveStyle({ height: 1.5, backgroundColor: theme.muted });
    expect(screen.getByTestId('own-week-line-label-1', { includeHiddenElements: true })).toHaveTextContent('5 h');
    expect(screen.queryByTestId('own-week-line-label-2', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('capacity-label', { includeHiddenElements: true })).toHaveTextContent('15 h');
    expect(screen.getByTestId('selected-week-hours', { includeHiddenElements: true })).toHaveTextContent('9 h');
    expect(screen.getByTestId('selected-week-hours-box', { includeHiddenElements: true })).toHaveStyle({ zIndex: 3 });
    fireEvent.press(screen.getByTestId('week-bar-1'));
    expect(select).toHaveBeenCalledWith(1);
    expect(screen.getByTestId('week-bar-1').props.accessibilityLabel).toBe('Week 1, 9 hours, you set aside 5 that week');
  });

  it('rounds the selected hours and scales to a larger per-week capacity', () => {
    render(<WeekStrip loads={[{ week: 1, hours: 8.6 }]} capacity={15} capacityOf={() => 40}
      currentWeek={1} selectedWeek={1} wallWeek={null} onSelectWeek={jest.fn()} />);
    expect(screen.getByTestId('selected-week-hours', { includeHiddenElements: true })).toHaveTextContent('9 h');
    expect(screen.getByTestId('week-bar-1')).toHaveStyle({ height: 8.6 / 40 * 140 });
    expect(screen.getByTestId('hours-grid-40')).toHaveStyle({ bottom: 140 });
  });

  // Review of #241: importantForAccessibility only hides on Android.
  it('hides the scale and the weekly label from VoiceOver on iOS too', () => {
    render(<WeekStrip loads={[{ week: 1, hours: 9 }]} capacity={15} currentWeek={1}
      selectedWeek={1} wallWeek={null} onSelectWeek={jest.fn()} />);
    expect(screen.getByTestId('hours-scale', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
    const gutter = screen.getByTestId('capacity-label-gutter', { includeHiddenElements: true });
    expect(gutter.props.accessibilityElementsHidden).toBe(true);
    expect(gutter.props.importantForAccessibility).toBe('no-hide-descendants');
    // aria-hidden also hides them in the web build (accessibilityElementsHidden is iOS only).
    expect(screen.getByTestId('hours-scale', { includeHiddenElements: true }).props['aria-hidden']).toBe(true);
    expect(gutter.props['aria-hidden']).toBe(true);
    expect(screen.getByTestId('selected-week-hours-box', { includeHiddenElements: true }).props['aria-hidden']).toBe(true);
  });

  it('puts the selected hours above the taller neighbouring bar, without taking taps', () => {
    const select = jest.fn();
    render(<WeekStrip loads={[{ week: 1, hours: 5 }, { week: 2, hours: 30 }, { week: 3, hours: 5 }]}
      capacity={10} currentWeek={1} selectedWeek={1} wallWeek={null} onSelectWeek={select} />);
    const box = screen.getByTestId('selected-week-hours-box', { includeHiddenElements: true });
    expect(box.props.pointerEvents).toBe('none');
    // Week 2's bar is 140 points tall, so the label sits above it, not over it.
    expect(box).toHaveStyle({ bottom: 144 });
    fireEvent.press(screen.getByTestId('week-bar-2'));
    expect(select).toHaveBeenCalledWith(2);
  });

  it('spaces the ticks out when a week is over 100 hours', () => {
    render(<WeekStrip loads={[{ week: 1, hours: 150 }]} capacity={15} currentWeek={1}
      selectedWeek={1} wallWeek={null} onSelectWeek={jest.fn()} />);
    expect(screen.getByTestId('hours-tick-140', { includeHiddenElements: true })).toHaveTextContent('140 h');
    expect(screen.queryByTestId('hours-tick-10', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByTestId('hours-tick-160', { includeHiddenElements: true })).toBeNull();
  });
});

describe('spoken hour counts (#362)', () => {
  it('uses one hour for a regular bar and a bar with its own hours', () => {
    render(<WeekStrip loads={[{ week: 1, hours: 1 }, { week: 2, hours: 0.5 }, { week: 3, hours: 2 }]}
      capacity={15} capacityOf={(week) => week === 2 ? 5 : 15}
      currentWeek={1} selectedWeek={1} wallWeek={null} onSelectWeek={jest.fn()} />);
    expect(screen.getByLabelText('Week 1, 1 hour')).toBeTruthy();
    expect(screen.getByLabelText('Week 2, 1 hour, you set aside 5 that week')).toBeTruthy();
    expect(screen.getByLabelText('Week 3, 2 hours')).toBeTruthy();
  });

  it('uses one hour when speaking about a one-hour capacity', () => {
    render(
      <SemesterProvider initial={{ ...wallSemester, weeklyCapacity: 1, tasks: [] }}>
        <WeekFigures hoursThisWeek={1} capacity={1} wallWeek={null} />
        <SpikeNotice notices={[{ week: 6, hours: 1, course: wallSemester.courses[0] }]} capacity={1} />
        <WeekScreen />
      </SemesterProvider>
    );
    expect(screen.getByLabelText(/This week:.*1 of your 1 hour set aside outside class$/)).toBeTruthy();
    expect(screen.getByLabelText(/busiest week, week 6, 1 of your 1 hour set aside outside class$/)).toBeTruthy();
    expect(screen.getByLabelText('0 of your 1 hour set aside outside class for work this week')).toBeTruthy();
  });
});

describe('one-week save feedback', () => {
  it('confirms a successful save, calls back, and hides feedback on a different week', async () => {
    const props = { week: 9, weeklyCapacity: 15, ownHours: null, onSave: jest.fn(async () => {}), onSaved: jest.fn() };
    const view = render(<WeekHoursEditor {...props} />);
    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    fireEvent.changeText(screen.getByTestId('own-week-hours-input'), '5');
    fireEvent.press(screen.getByTestId('own-week-hours-save'));
    await act(async () => {});
    expect(screen.getByTestId('own-week-hours-saved')).toHaveTextContent(/Saved$/);
    expect(screen.getByTestId('own-week-hours-saved').props.accessibilityLabel).toBe('Saved. Week 9 now has 5 hours; your other weeks stay at 15 hours a week.');
    expect(screen.getByTestId('own-week-hours-saved').props.accessibilityLiveRegion).toBe('polite');
    expect(props.onSaved).toHaveBeenCalledTimes(1);
    view.rerender(<WeekHoursEditor {...props} week={10} />);
    expect(screen.queryByTestId('own-week-hours-saved')).toBeNull();
    view.rerender(<WeekHoursEditor {...props} />);
    expect(screen.queryByTestId('own-week-hours-saved')).toBeNull();
  });

  it('confirms going back to the hours a week', async () => {
    const props = { week: 9, weeklyCapacity: 15, ownHours: 5, onSave: jest.fn(async () => {}), onSaved: jest.fn() };
    render(<WeekHoursEditor {...props} />);
    fireEvent.press(screen.getByTestId('own-week-hours-clear'));
    await act(async () => {});
    expect(props.onSave).toHaveBeenCalledWith(null);
    expect(screen.getByTestId('own-week-hours-saved').props.accessibilityLabel).toBe('Saved. Week 9 is back to your 15 hours a week.');
    expect(props.onSaved).toHaveBeenCalledTimes(1);
  });

  it('does not announce or scroll after a failed save', async () => {
    const props = { week: 9, weeklyCapacity: 15, ownHours: 5, onSave: jest.fn(async () => { throw new Error('offline'); }), onSaved: jest.fn() };
    render(<WeekHoursEditor {...props} />);
    fireEvent.press(screen.getByTestId('own-week-hours-clear'));
    await act(async () => {});
    expect(screen.queryByTestId('own-week-hours-saved')).toBeNull();
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it('does not announce or scroll an old save after a different week is selected', async () => {
    let finish!: () => void;
    const props = { week: 9, weeklyCapacity: 15, ownHours: 5,
      onSave: () => new Promise<void>((resolve) => { finish = resolve; }), onSaved: jest.fn() };
    const view = render(<WeekHoursEditor {...props} />);
    fireEvent.press(screen.getByTestId('own-week-hours-clear'));
    view.rerender(<WeekHoursEditor {...props} week={10} />);
    await act(async () => { finish(); });
    expect(screen.queryByTestId('own-week-hours-saved')).toBeNull();
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it('scrolls Forecast back to the measured chart card after saving', async () => {
    const scroll = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      render(<SemesterProvider initial={wallSemester}><Forecast /></SemesterProvider>);
      fireEvent(screen.getByTestId('forecast-chart'), 'layout', { nativeEvent: { layout: { y: 120 } } });
      fireEvent.press(screen.getByTestId('week-bar-9'));
      fireEvent.press(screen.getByTestId('own-week-hours-change'));
      fireEvent.changeText(screen.getByTestId('own-week-hours-input'), '5');
      fireEvent.press(screen.getByTestId('own-week-hours-save'));
      await act(async () => {});
      expect(scroll).toHaveBeenCalledWith({ y: 120, animated: true });
    } finally {
      scroll.mockRestore();
    }
  });
});

/**
 * Review of #241 (Codex New, 8 Dec): accessibilityLiveRegion only works on
 * Android, so VoiceOver heard nothing after a save while the screen scrolled
 * back to the chart. On iOS the message is now announced, queued after
 * whatever VoiceOver is saying; on Android the live region still reads it.
 */
describe('one-week save feedback on VoiceOver', () => {
  let announce: jest.SpyInstance;
  beforeEach(() => {
    // React Native's Jest setup already makes this a shared mock, so clear
    // the calls left by earlier saves in this file.
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    announce.mockClear();
  });
  afterEach(() => announce.mockRestore());

  const setWeek = async (props: React.ComponentProps<typeof WeekHoursEditor>, hours: string) => {
    render(<WeekHoursEditor {...props} />);
    fireEvent.press(screen.getByTestId('own-week-hours-change'));
    fireEvent.changeText(screen.getByTestId('own-week-hours-input'), hours);
    fireEvent.press(screen.getByTestId('own-week-hours-save'));
    await act(async () => {});
  };

  it('announces a saved week on iOS', async () => {
    await setWeek({ week: 9, weeklyCapacity: 15, ownHours: null, onSave: async () => {} }, '5');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Saved. Week 9 now has 5 hours; your other weeks stay at 15 hours a week.', { queue: true });
  });

  it('announces going back to the hours a week on iOS', async () => {
    render(<WeekHoursEditor week={9} weeklyCapacity={15} ownHours={5} onSave={async () => {}} />);
    fireEvent.press(screen.getByTestId('own-week-hours-clear'));
    await act(async () => {});
    expect(announce).toHaveBeenCalledWith('Saved. Week 9 is back to your 15 hours a week.', { queue: true });
  });

  it('announces nothing when the save fails', async () => {
    await setWeek({ week: 9, weeklyCapacity: 15, ownHours: null,
      onSave: async () => { throw new Error('offline'); } }, '5');
    expect(announce).not.toHaveBeenCalled();
  });

  it('announces nothing for an old save after a different week is selected', async () => {
    let finish!: () => void;
    const props = { week: 9, weeklyCapacity: 15, ownHours: 5,
      onSave: () => new Promise<void>((resolve) => { finish = resolve; }) };
    const view = render(<WeekHoursEditor {...props} />);
    fireEvent.press(screen.getByTestId('own-week-hours-clear'));
    view.rerender(<WeekHoursEditor {...props} week={10} />);
    await act(async () => { finish(); });
    expect(announce).not.toHaveBeenCalled();
  });

  it('announces nothing after the editor has closed', async () => {
    let finish!: () => void;
    const view = render(<WeekHoursEditor week={9} weeklyCapacity={15} ownHours={5}
      onSave={() => new Promise<void>((resolve) => { finish = resolve; })} />);
    fireEvent.press(screen.getByTestId('own-week-hours-clear'));
    view.unmount();
    await act(async () => { finish(); });
    expect(announce).not.toHaveBeenCalled();
  });

  it('leaves Android to the live region, so it is not read twice', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await setWeek({ week: 9, weeklyCapacity: 15, ownHours: null, onSave: async () => {} }, '5');
      expect(announce).not.toHaveBeenCalled();
      expect(screen.getByTestId('own-week-hours-saved').props.accessibilityLiveRegion).toBe('polite');
    } finally {
      os.restore();
    }
  });
});
