import React from 'react';
import { Appearance, StyleSheet } from 'react-native';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import Courses from '../app/(tabs)/courses';
import Forecast from '../app/(tabs)/index';
import Week from '../app/(tabs)/week';
import { DarkModeSwitch } from '../components/DarkModeSwitch';
import { EmptySemesterScreen } from '../components/EmptyState';
import { AppearanceProvider, AppearanceStorage, useAppearance } from '../state/appearance';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';
import { darkTheme, lightTheme, useTheme } from '../theme';

/**
 * #251: the in-app choice of Same as phone, Light or Dark. mockPhone stands in
 * for the phone's setting. Appearance.setColorScheme is replaced by a stand-in
 * that does what the phone does: useColorScheme then reports the override,
 * or the phone's setting again after "auto".
 */
let mockPhone: 'light' | 'dark' = 'light';
let mockOverride: 'light' | 'dark' | null = null;
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockOverride ?? mockPhone,
}));

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation((scheme) => {
  mockOverride = scheme === 'light' || scheme === 'dark' ? scheme : null;
});

afterEach(() => {
  mockPhone = 'light';
  mockOverride = null;
  setColorScheme.mockClear();
});

/** A stand-in for the phone's storage, with what it was asked to save. */
function memoryStorage(saved: string | null = null): AppearanceStorage & { saves: string[] } {
  const saves: string[] = [];
  return {
    saves,
    load: async () => saved,
    save: async (value) => {
      saves.push(value);
    },
  };
}

function renderTheme(storage: AppearanceStorage = memoryStorage()) {
  return renderHook(() => ({ theme: useTheme(), appearance: useAppearance() }), {
    wrapper: ({ children }) => <AppearanceProvider storage={storage}>{children}</AppearanceProvider>,
  });
}

function renderSwitch(storage: AppearanceStorage = memoryStorage()) {
  return render(
    <AppearanceProvider storage={storage}>
      <DarkModeSwitch />
    </AppearanceProvider>
  );
}

/** Whether the dark mode switch is on. */
function switchOn(): boolean {
  return screen.getByTestId('dark-mode-switch').props.value;
}

/** The colour an icon is drawn in. */
function iconColor(testID: string): unknown {
  return StyleSheet.flatten(screen.getByTestId(testID).props.style).color;
}

function flip(on: boolean) {
  fireEvent(screen.getByTestId('dark-mode-switch'), 'valueChange', on);
}

describe('Choosing Light or Dark in the app (#251)', () => {
  it('starts on Same as phone, and follows the phone', async () => {
    mockPhone = 'dark';
    const { result } = renderTheme();
    await act(async () => {});
    expect(result.current.appearance.choice).toBe('system');
    expect(result.current.theme).toBe(darkTheme);
  });

  it('uses dark when the student chose Dark, even if the phone is Light', async () => {
    mockPhone = 'light';
    const { result } = renderTheme();
    await act(async () => result.current.appearance.choose('dark'));
    expect(result.current.theme).toBe(darkTheme);
  });

  it('uses light when the student chose Light, even if the phone is Dark', async () => {
    mockPhone = 'dark';
    const { result } = renderTheme();
    await act(async () => result.current.appearance.choose('light'));
    expect(result.current.theme).toBe(lightTheme);
  });

  it('follows the phone again after choosing Same as phone', async () => {
    mockPhone = 'dark';
    const { result } = renderTheme();
    await act(async () => result.current.appearance.choose('light'));
    await act(async () => result.current.appearance.choose('system'));
    expect(result.current.theme).toBe(darkTheme);
  });

  it('hands the choice to React Native, with "auto" for Same as phone', async () => {
    const { result } = renderTheme();
    await act(async () => result.current.appearance.choose('dark'));
    await act(async () => result.current.appearance.choose('light'));
    await act(async () => result.current.appearance.choose('system'));
    expect(setColorScheme.mock.calls).toEqual([['dark'], ['light'], ['auto']]);
  });

  it('shows the switch off when the phone is Light', async () => {
    mockPhone = 'light';
    renderSwitch();
    await act(async () => {});
    expect(switchOn()).toBe(false);
    // The sun is the one lit up.
    expect(iconColor('light-icon')).toBe(lightTheme.accent);
    expect(iconColor('dark-icon')).toBe(lightTheme.faint);
  });

  it('shows the switch on when the phone is Dark', async () => {
    mockPhone = 'dark';
    renderSwitch();
    await act(async () => {});
    expect(switchOn()).toBe(true);
  });

  it('tells a screen reader it is the dark mode switch', async () => {
    renderSwitch();
    await act(async () => {});
    expect(screen.getByLabelText('Dark mode')).toBe(screen.getByTestId('dark-mode-switch'));
  });

  it('turns dark as soon as the switch is turned on', async () => {
    renderSwitch();
    await act(async () => {});
    flip(true);
    expect(switchOn()).toBe(true);
    expect(setColorScheme).toHaveBeenCalledWith('dark');
    // Now the moon is the one lit up, in the dark theme's accent.
    expect(iconColor('dark-icon')).toBe(darkTheme.accent);
    expect(iconColor('light-icon')).toBe(darkTheme.faint);
  });

  it('chooses Light when the switch is turned off, even on a Dark phone', async () => {
    mockPhone = 'dark';
    renderSwitch();
    await act(async () => {});
    flip(false);
    expect(switchOn()).toBe(false);
    expect(setColorScheme).toHaveBeenCalledWith('light');
  });

  it('saves the choice so the app opens the same way next time', async () => {
    const storage = memoryStorage();
    renderSwitch(storage);
    await act(async () => {});
    flip(true);
    flip(false);
    expect(storage.saves).toEqual(['dark', 'light']);
  });

  it('opens with the choice saved last time', async () => {
    renderSwitch(memoryStorage('dark'));
    await waitFor(() => expect(switchOn()).toBe(true));
    expect(setColorScheme).toHaveBeenCalledWith('dark');
  });

  it('ignores a saved value it does not know', async () => {
    renderSwitch(memoryStorage('purple'));
    await act(async () => {});
    expect(switchOn()).toBe(false);
    expect(setColorScheme).not.toHaveBeenCalled();
  });

  it('still follows the phone if the saved choice cannot be read', async () => {
    mockPhone = 'dark';
    const { result } = renderTheme({
      load: () => Promise.reject(new Error('locked')),
      save: async () => {},
    });
    await act(async () => {});
    expect(result.current.theme).toBe(darkTheme);
  });

  it('still changes the look if saving fails', async () => {
    const { result } = renderTheme({ load: async () => null, save: () => Promise.reject(new Error('full')) });
    await act(async () => result.current.appearance.choose('dark'));
    expect(result.current.theme).toBe(darkTheme);
  });
});

describe('Where the switch is (#251)', () => {
  it.each([
    ['Forecast', Forecast],
    ['This week', Week],
    ['Courses', Courses],
  ] as [string, React.ComponentType][])('is at the top of %s', (_name, Screen) => {
    render(<SemesterProvider initial={wallSemester}><Screen /></SemesterProvider>);
    expect(screen.getByTestId('dark-mode-switch')).toBeTruthy();
  });

  it('is on the empty screens, so a new student can choose before adding a course', () => {
    const empty = { ...wallSemester, courses: [], tasks: [] };
    render(
      <SemesterProvider initial={empty}>
        <EmptySemesterScreen title="Courses" message="Start with courses." />
      </SemesterProvider>
    );
    expect(screen.getByTestId('dark-mode-switch')).toBeTruthy();
  });
});

/**
 * End-to-end pass, 8 Dec 2026: in the web build, turning the switch on threw
 * "Appearance.setColorScheme is not a function" and showed the red error
 * screen. React Native Web has no setColorScheme, so the choice has to reach
 * useTheme without it. Here setColorScheme is taken away, as on the web.
 */
describe('On the web, where React Native cannot be told the choice (#251)', () => {
  const realSetColorScheme = Appearance.setColorScheme;
  beforeEach(() => {
    (Appearance as { setColorScheme?: unknown }).setColorScheme = undefined;
  });
  afterEach(() => {
    Appearance.setColorScheme = realSetColorScheme;
  });

  it('turns dark when the switch is turned on, without an error', async () => {
    renderSwitch();
    await act(async () => {});
    expect(() => flip(true)).not.toThrow();
    expect(switchOn()).toBe(true);
  });

  it('uses the chosen look even though the phone setting has not changed', async () => {
    const { result } = renderTheme();
    await act(async () => result.current.appearance.choose('dark'));
    expect(result.current.theme).toBe(darkTheme);
    mockPhone = 'dark';
    await act(async () => result.current.appearance.choose('light'));
    expect(result.current.theme).toBe(lightTheme);
  });

  it('follows the browser again after Same as phone', async () => {
    mockPhone = 'dark';
    const { result } = renderTheme();
    await act(async () => result.current.appearance.choose('light'));
    await act(async () => result.current.appearance.choose('system'));
    expect(result.current.theme).toBe(darkTheme);
  });

  it('opens with the choice saved last time', async () => {
    const { result } = renderTheme(memoryStorage('dark'));
    await waitFor(() => expect(result.current.theme).toBe(darkTheme));
  });
});
