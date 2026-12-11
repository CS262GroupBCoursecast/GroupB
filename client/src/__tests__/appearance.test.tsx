import React from 'react';
import { Appearance } from 'react-native';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import Courses from '../app/(tabs)/courses';
import Forecast from '../app/(tabs)/index';
import Week from '../app/(tabs)/week';
import { AppearancePicker } from '../components/AppearancePicker';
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

function renderPicker(storage: AppearanceStorage = memoryStorage()) {
  return render(
    <AppearanceProvider storage={storage}>
      <AppearancePicker />
    </AppearanceProvider>
  );
}

/** The option the picker shows as chosen. */
function chosen(): string {
  const options = ['system', 'light', 'dark'].filter(
    (value) => screen.getByTestId(`appearance-${value}`).props.accessibilityState.checked
  );
  expect(options).toHaveLength(1);
  return options[0];
}

function pick(value: 'system' | 'light' | 'dark') {
  fireEvent.press(screen.getByTestId(`appearance-${value}`));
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

  it('shows Same as phone chosen until the student picks', async () => {
    mockPhone = 'dark';
    renderPicker();
    await act(async () => {});
    expect(chosen()).toBe('system');
  });

  it('offers Same as phone, Light and Dark as one group a screen reader can read (#315)', async () => {
    renderPicker();
    await act(async () => {});
    expect(screen.getByTestId('appearance-picker').props.accessibilityRole).toBe('radiogroup');
    expect(screen.getByLabelText('Same as phone').props.accessibilityRole).toBe('radio');
    expect(screen.getByLabelText('Light')).toBeTruthy();
    expect(screen.getByLabelText('Dark')).toBeTruthy();
  });

  it('turns dark as soon as Dark is picked', async () => {
    renderPicker();
    await act(async () => {});
    pick('dark');
    expect(chosen()).toBe('dark');
    expect(setColorScheme).toHaveBeenCalledWith('dark');
  });

  it('chooses Light even on a Dark phone', async () => {
    mockPhone = 'dark';
    renderPicker();
    await act(async () => {});
    pick('light');
    expect(chosen()).toBe('light');
    expect(setColorScheme).toHaveBeenCalledWith('light');
  });

  it('can go back to following the phone, which the old switch could not (#315)', async () => {
    renderPicker();
    await act(async () => {});
    pick('dark');
    pick('system');
    expect(chosen()).toBe('system');
    expect(setColorScheme).toHaveBeenLastCalledWith('auto');
  });

  it('saves the choice so the app opens the same way next time', async () => {
    const storage = memoryStorage();
    renderPicker(storage);
    await act(async () => {});
    pick('dark');
    pick('light');
    expect(storage.saves).toEqual(['dark', 'light']);
  });

  it('opens with the choice saved last time', async () => {
    renderPicker(memoryStorage('dark'));
    await waitFor(() => expect(chosen()).toBe('dark'));
    expect(setColorScheme).toHaveBeenCalledWith('dark');
  });

  it('ignores a saved value it does not know', async () => {
    renderPicker(memoryStorage('purple'));
    await act(async () => {});
    expect(chosen()).toBe('system');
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

describe('Where the settings are (#315)', () => {
  it.each([
    ['Forecast', Forecast],
    ['This week', Week],
    ['Courses', Courses],
  ] as [string, React.ComponentType][])('has one Settings button at the top of %s, and no switch, ? or log out', (_name, Screen) => {
    render(<SemesterProvider initial={wallSemester}><Screen /></SemesterProvider>);
    expect(screen.getByTestId('open-settings')).toBeTruthy();
    expect(screen.getByLabelText('Settings')).toBe(screen.getByTestId('open-settings'));
    expect(screen.queryByTestId('dark-mode-switch')).toBeNull();
    expect(screen.queryByTestId('open-welcome')).toBeNull();
    expect(screen.queryByTestId('log-out')).toBeNull();
  });

  it('is on the empty screens, so a new student can choose before adding a course', () => {
    const empty = { ...wallSemester, courses: [], tasks: [] };
    render(
      <SemesterProvider initial={empty}>
        <EmptySemesterScreen title="Courses" example="courses" headline="All your courses in one place" message="Start with courses." />
      </SemesterProvider>
    );
    expect(screen.getByTestId('open-settings')).toBeTruthy();
    expect(screen.queryByTestId('open-welcome')).toBeNull();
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

  it('turns dark when Dark is picked, without an error', async () => {
    renderPicker();
    await act(async () => {});
    expect(() => pick('dark')).not.toThrow();
    expect(chosen()).toBe('dark');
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
