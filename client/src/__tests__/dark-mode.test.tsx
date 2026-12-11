import React from 'react';
import { StyleSheet } from 'react-native';
import { render, renderHook, screen } from '@testing-library/react-native';
import appJson from '../../app.json';
import Courses from '../app/(tabs)/courses';
import Forecast from '../app/(tabs)/index';
import Week from '../app/(tabs)/week';
import AddCourse from '../app/add-course';
import Syllabus from '../app/syllabus';
import Upcoming from '../app/upcoming';
import { EmptyState } from '../components/EmptyState';
import { LoadPill } from '../components/LoadPill';
import { SemesterProvider } from '../state/semester-store';
import { wallSemester } from '../testing/fixtures';
import { darkTheme, lightTheme, useTheme } from '../theme';

/**
 * #251: the app follows the phone's Light or Dark setting. The tests stand in
 * for the phone's setting. Jest only lets a mock use outside variables whose
 * names start with "mock".
 */
let mockScheme: 'light' | 'dark' | null = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme,
}));

afterEach(() => {
  mockScheme = 'light';
});

/** The colour a piece of text is drawn in, after its styles are merged. */
function colorOf(text: string): unknown {
  return StyleSheet.flatten(screen.getByText(text).props.style).color;
}

describe('Dark mode (#251)', () => {
  it('uses the dark colours when the phone is set to Dark', () => {
    mockScheme = 'dark';
    const { result } = renderHook(() => useTheme());
    expect(result.current).toBe(darkTheme);
  });

  it('uses the light colours when the phone is set to Light', () => {
    mockScheme = 'light';
    const { result } = renderHook(() => useTheme());
    expect(result.current).toBe(lightTheme);
  });

  it('uses the light colours when the phone does not say', () => {
    mockScheme = null;
    const { result } = renderHook(() => useTheme());
    expect(result.current).toBe(lightTheme);
  });

  it('gives the dark theme a colour for everything the light one has', () => {
    expect(Object.keys(darkTheme).sort()).toEqual(Object.keys(lightTheme).sort());
  });

  it('keeps the spacing and touch sizes the same in both', () => {
    expect(darkTheme.space).toEqual(lightTheme.space);
    expect(darkTheme.touchTarget).toEqual(lightTheme.touchTarget);
    expect(darkTheme.radius).toBe(lightTheme.radius);
  });

  it('draws a card in light text on a dark surface', () => {
    mockScheme = 'dark';
    render(<EmptyState title="No courses yet" message="Add a course to begin." />);
    expect(colorOf('No courses yet')).toBe(darkTheme.ink);
    expect(colorOf('Add a course to begin.')).not.toBe(lightTheme.muted);
  });

  it('changes colour when the phone changes, without reopening the app', () => {
    mockScheme = 'light';
    const { rerender } = render(<EmptyState title="No courses yet" message="Add a course to begin." />);
    expect(colorOf('No courses yet')).toBe(lightTheme.ink);

    mockScheme = 'dark';
    rerender(<EmptyState title="No courses yet" message="Add a course to begin." />);
    expect(colorOf('No courses yet')).toBe(darkTheme.ink);
  });

  it('uses the dark heavy-week colour for a heavy week', () => {
    mockScheme = 'dark';
    render(<LoadPill hours={30} capacity={15} />);
    const dot = StyleSheet.flatten(screen.getByTestId('load-pill-dot').props.style);
    expect(dot.backgroundColor).toBe(darkTheme.heavy);
  });

});

/**
 * Every colour a screen draws with: text, backgrounds and borders. The kind
 * tiles are left out: their colours are fixed and the same in both modes, so
 * their white letters are not a light-theme colour left behind.
 */
type Node = ReturnType<typeof screen.UNSAFE_root.findAll>[number];

function colorsDrawn(): string[] {
  const inTiles = new Set<Node>(
    screen.UNSAFE_root
      .findAll((node: Node) => typeof node.type === 'string' && node.props.testID === 'category-tile')
      .flatMap((tile: Node) => tile.findAll((node: Node) => typeof node.type === 'string'))
  );
  const drawn = screen.UNSAFE_root.findAll((node: Node) => typeof node.type === 'string' && !inTiles.has(node));
  return drawn.flatMap((node: Node) => {
    const style = StyleSheet.flatten(node.props.style) ?? {};
    return [style.color, style.backgroundColor, style.borderColor].filter(
      (color): color is string => typeof color === 'string'
    );
  });
}

describe('Every screen follows the phone (#251)', () => {
  const SCREENS: [string, React.ComponentType][] = [
    ['Forecast', Forecast],
    ['This week', Week],
    ['Courses', Courses],
    ['Add a course', AddCourse],
    ['Add a Syllabus', Syllabus],
    ['Upcoming assignments', Upcoming],
  ];

  it.each(SCREENS)('%s has no light-theme colours left in dark mode', (_name, Screen) => {
    mockScheme = 'dark';
    render(<SemesterProvider initial={wallSemester}><Screen /></SemesterProvider>);
    const light = [lightTheme.bg, lightTheme.surface, lightTheme.ink, lightTheme.muted];
    const drawn = colorsDrawn();
    expect(drawn).toContain(darkTheme.ink);
    expect(drawn.filter((color) => light.includes(color))).toEqual([]);
  });

  it('tells Expo the app has a dark look as well as a light one', () => {
    expect(appJson.expo.userInterfaceStyle).toBe('automatic');
  });
});
