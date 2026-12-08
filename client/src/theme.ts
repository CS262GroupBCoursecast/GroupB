import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useAppearance } from './state/appearance';
import { Category } from './lib/categories';
import { LoadBand, loadBand } from './lib/workload';

/** The colours that change between light and dark (#251). */
type Colors = {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  faint: string;
  rule: string;
  accent: string;
  accentSoft: string;
  /** Text and icons drawn on top of accent, such as a button's label. */
  onAccent: string;
  /** Quieter text on accent, such as the small lines on the teal card. */
  onAccentSoft: string;
  calm: string;
  moderate: string;
  heavy: string;
};

const lightColors: Colors = {
  bg: '#F3F6F6',
  surface: '#FFFFFF',
  ink: '#16202A',
  muted: '#5A6A72',
  /**
   * Labels, axis numbers, placeholders and inactive tabs. It is the lightest
   * grey of this tone that still reads: 4.5 to 1 on bg and 4.9 on surface,
   * the WCAG AA minimum for small text (the old #93A3A8 was only 2.4 to 1).
   */
  faint: '#677276',
  rule: '#DCE4E4',
  accent: '#1F5C6B',
  accentSoft: '#E2EDEF',
  onAccent: '#FFFFFF',
  onAccentSoft: 'rgba(255, 255, 255, 0.78)',

  /** Load relative to capacity. Also the legend on the semester screen. */
  calm: '#3F7F6E',
  moderate: '#B8912A',
  heavy: '#A93F30',
};

/**
 * The same tones, turned around: a near-black blue-grey background, light
 * text, and lighter accent and band colours so they still read on it.
 * contrast.test.ts checks every text colour against both backgrounds.
 */
const darkColors: Colors = {
  bg: '#11181C',
  surface: '#1B2429',
  ink: '#E6EDEF',
  muted: '#A9B6BC',
  faint: '#8C999F',
  rule: '#2E3B42',
  accent: '#7CC4D4',
  accentSoft: '#1D3A42',
  onAccent: '#0B1A1F',
  onAccentSoft: 'rgba(11, 26, 31, 0.78)',

  calm: '#6CC3A0',
  moderate: '#E0BC5E',
  heavy: '#F2907D',
};

/** What does not change between light and dark. */
const layout = {
  space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  /** Minimum visible touch area; layout owns the surrounding spacing. */
  touchTarget: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  radius: 6,
} as const;

export const lightTheme = { ...lightColors, ...layout, dark: false };
export const darkTheme = { ...darkColors, ...layout, dark: true };
export type Theme = typeof lightTheme;

/**
 * The light theme, for tests and for code that runs outside a component.
 * Screens and components use useTheme(), so they follow the phone.
 */
export const theme: Theme = lightTheme;

/**
 * The theme to draw with (#251). useColorScheme reports the phone's Light or
 * Dark setting, unless the student chose Light or Dark in the app
 * (state/appearance.tsx), which wins on phones and on the web.
 */
export function useTheme(): Theme {
  const { choice } = useAppearance();
  const phone = useColorScheme();
  // The student's own choice wins, also on the web, where Appearance cannot
  // be told it; "system" follows the phone (or the browser).
  const scheme = choice === 'system' ? phone : choice;
  return scheme === 'dark' ? darkTheme : lightTheme;
}

/**
 * A component's styles for the current theme. makeStyles is a function
 * outside the component, so the styles are only rebuilt when the theme
 * changes, not on every render.
 */
export function useStyles<T>(makeStyles: (theme: Theme) => T): T {
  const current = useTheme();
  return useMemo(() => makeStyles(current), [makeStyles, current]);
}

/** The colour of the load band a week's projected hours falls into. */
export function loadColor(hours: number, capacity: number, current: Theme): string {
  const band: LoadBand = loadBand(hours, capacity);
  return current[band];
}

const CATEGORY_COLORS: Record<Category, string> = {
  exam: '#7B3F6E',
  project: '#35507F',
  problemSet: '#2E6B5A',
  reading: '#6E5A2E',
  writing: '#8A4A35',
  homework: '#46607A',
};

/**
 * The colour of a category, or a neutral one when the category is unknown.
 * The tiles carry white letters, so these stay the same in dark mode.
 */
export function categoryColor(category: Category | undefined): string {
  return category === undefined ? lightTheme.faint : CATEGORY_COLORS[category];
}
