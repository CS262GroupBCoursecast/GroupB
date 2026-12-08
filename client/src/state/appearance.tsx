import * as SecureStore from 'expo-secure-store';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';

/**
 * #251: the student's choice of look. "system" follows the phone's own Light
 * or Dark setting; "light" and "dark" ignore it. The app is for phones, so the
 * choice is handed to React Native's Appearance.setColorScheme: useColorScheme
 * (and so useTheme) then reports it, and the phone's own pieces drawn over the
 * app (alerts, the keyboard, the date picker) follow it too.
 *
 * React Native Web has no setColorScheme, so turning the switch on in the web
 * build used to throw. useTheme now reads the choice from here as well, and
 * the call is only made where it exists.
 */
export type AppearanceChoice = 'system' | 'light' | 'dark';

export const APPEARANCE_CHOICES: { value: AppearanceChoice; label: string }[] = [
  { value: 'system', label: 'Same as phone' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Where the choice is kept between visits, so the app opens the way it was left. */
export type AppearanceStorage = {
  load: () => Promise<string | null>;
  save: (value: string) => Promise<void>;
};

const KEY = 'crunchweek.appearance';

/** SecureStore, which the log-in session already uses. The choice is not secret. */
export const deviceStorage: AppearanceStorage = {
  load: () => SecureStore.getItemAsync(KEY),
  save: (value) => SecureStore.setItemAsync(KEY, value),
};

/**
 * Tells React Native which look to use, so the phone's own pieces follow it.
 * "auto" removes any override. The web has no setColorScheme, so it is skipped
 * there; useTheme reads the choice from AppearanceContext either way.
 */
function apply(choice: AppearanceChoice) {
  if (typeof Appearance.setColorScheme === 'function') {
    Appearance.setColorScheme(choice === 'system' ? 'auto' : choice);
  }
}

function isChoice(value: string | null): value is AppearanceChoice {
  return APPEARANCE_CHOICES.some((choice) => choice.value === value);
}

type AppearanceState = { choice: AppearanceChoice; choose: (choice: AppearanceChoice) => void };

const AppearanceContext = createContext<AppearanceState | null>(null);

/** Holds the choice for the whole app, Log in included. */
export function AppearanceProvider({
  storage = deviceStorage,
  children,
}: {
  storage?: AppearanceStorage;
  children: React.ReactNode;
}) {
  const [choice, setChoice] = useState<AppearanceChoice>('system');

  // Read the saved choice once. Until it arrives (or if it can't be read) the
  // app follows the phone, which is also what a new student gets.
  useEffect(() => {
    let current = true;
    storage
      .load()
      .then((saved) => {
        if (current && isChoice(saved)) {
          apply(saved);
          setChoice(saved);
        }
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [storage]);

  const value = useMemo<AppearanceState>(
    () => ({
      choice,
      choose: (next) => {
        apply(next);
        setChoice(next);
        // The look changes at once; if saving fails, it is only lost on restart.
        storage.save(next).catch(() => {});
      },
    }),
    [choice, storage]
  );

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

/**
 * The choice, or "system" when there is no provider (tests and previews that
 * render one screen on its own).
 */
export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext) ?? { choice: 'system', choose: () => {} };
}
