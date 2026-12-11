import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
} from 'react-native';
import { Theme, useStyles, useTheme } from '../theme';

/** How long "Saved" stays on screen after a save. */
export const SAVED_MS = 2500;

/**
 * Whether the phone asks for less motion. It starts as true, so nothing
 * moves before the setting has been read.
 */
export function useReduceMotion(): boolean {
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let mounted = true;
    let preferenceChanged = false;

    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        preferenceChanged = true;
        setReduceMotion(enabled);
      }
    );

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted && !preferenceChanged) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}

const SIZES = {
  // The Forecast's week bars, rising and falling (#264).
  large: { count: 5, width: 10, height: 36, gap: 6, radius: 3, still: [0.4, 0.7, 1, 0.7, 0.4] },
  // Small enough to sit beside a button's words.
  small: { count: 3, width: 3, height: 14, gap: 2, radius: 1, still: [0.5, 1, 0.5] },
} as const;

/**
 * #308: the one moving indicator in the app. Bars in the app's teal rise and
 * fall in a wave, like the Forecast's weeks. With Reduce Motion on they
 * stand still in a low, high, low shape, so it still reads as "working".
 */
export function BusyBars({ size = 'large', color, testID }: {
  size?: keyof typeof SIZES;
  /** Defaults to the accent; a button passes its text colour. */
  color?: string;
  testID?: string;
}) {
  const theme = useTheme();
  const reduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const shape = SIZES[size];

  useEffect(() => {
    progress.setValue(0);

    if (reduceMotion) return;

    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [progress, reduceMotion]);

  return (
    <View
      testID={testID}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.bars, { gap: shape.gap, height: shape.height + 2 }]}
    >
      {Array.from({ length: shape.count }, (_, index) => (
        <Animated.View
          key={index}
          testID={testID === undefined ? undefined : `${testID}-bar-${index}`}
          style={[
            styles.bar,
            {
              width: shape.width,
              height: shape.height,
              borderRadius: shape.radius,
              backgroundColor: color ?? theme.accent,
              transform: [{
                scaleY: reduceMotion
                  ? shape.still[index]
                  : progress.interpolate({
                      inputRange: Array.from({ length: 11 }, (_, step) => step / 10),
                      outputRange: Array.from(
                        { length: 11 },
                        (_, step) =>
                          0.65 + 0.35 * Math.sin(2 * Math.PI * (step / 10 - index / shape.count))
                      ),
                    }),
              }],
            },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * A soft card with the large bars and what is happening under them, for
 * waits that take a while: reading a syllabus, loading the semester or the
 * Moodle calendar.
 */
export function BusyPanel({ message, testID = 'busy-panel' }: { message: string; testID?: string }) {
  const panelStyles = useStyles(makeStyles);

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
      style={panelStyles.panel}
    >
      <BusyBars testID={`${testID}-bars`} />
      <Text style={panelStyles.message}>{message}</Text>
    </View>
  );
}

/**
 * A button's words. While it is busy the words change (Save becomes
 * Saving…) and small bars move beside them in the same colour.
 */
export function BusyLabel({ busy, label, busyLabel, style, testID = 'busy-bars' }: {
  busy: boolean;
  label: string;
  busyLabel: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}) {
  if (!busy) return <Text style={style}>{label}</Text>;

  const { color, textAlign } = StyleSheet.flatten(style) ?? {};
  // The bars and words sit where the words alone did, so nothing jumps.
  const justifyContent = textAlign === 'center' ? 'center' : textAlign === 'right' ? 'flex-end' : 'flex-start';
  return (
    <View style={[styles.label, { justifyContent }]}>
      <BusyBars size="small" testID={testID} color={typeof color === 'string' ? color : undefined} />
      <Text style={style}>{busyLabel}</Text>
    </View>
  );
}

/** A tick and "Saved", shown for a moment after a save that leaves the screen as it was. */
export function SavedNote({ testID, text = 'Saved', label }: {
  testID?: string;
  text?: string;
  /** What a screen reader hears instead, when "Saved" alone says too little (#354). */
  label?: string;
}) {
  const theme = useTheme();
  const noteStyles = useStyles(makeStyles);

  return (
    <View testID={testID} style={styles.label} accessibilityLiveRegion="polite"
      accessible={label !== undefined} accessibilityLabel={label}>
      <Ionicons name="checkmark-circle" size={14} color={theme.accent} />
      <Text style={noteStyles.saved}>{text}</Text>
    </View>
  );
}

/**
 * Whether to show SavedNote: markSaved() turns it on, and it turns itself
 * off after SAVED_MS. Saving again restarts the time.
 */
export function useSavedFlash(): [boolean, () => void] {
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) clearTimeout(timer.current);
  }, []);

  const markSaved = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    setSaved(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setSaved(false);
    }, SAVED_MS);
  }, []);

  return [saved, markSaved];
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  bar: { transformOrigin: 'bottom' },
  label: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  panel: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.space.md,
    gap: theme.space.sm,
    backgroundColor: theme.accentSoft,
    borderRadius: theme.radius,
  },
  message: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.ink,
    textAlign: 'center',
  },
  saved: { fontSize: 12, fontWeight: '700', color: theme.accent },
});
