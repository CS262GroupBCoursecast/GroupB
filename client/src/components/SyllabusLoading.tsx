import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Theme, useStyles, useTheme } from '../theme';

export function SyllabusLoading({ message }: { message: string }) {
  const styles = useStyles(makeStyles);
  const [reduceMotion, setReduceMotion] = useState(true);
  const [progress] = useState(() => new Animated.Value(0));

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
      testID="syllabus-loading"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
      style={styles.container}
    >
      <View style={styles.bars}>
        {[0, 1, 2, 3, 4].map((index) => (
          <Animated.View
            key={index}
            testID={`syllabus-loading-bar-${index}`}
            style={[
              styles.bar,
              {
                transform: [{
                  scaleY: reduceMotion
                    ? [0.4, 0.7, 1, 0.7, 0.4][index]
                    : progress.interpolate({
                        inputRange: Array.from(
                          { length: 11 },
                          (_, step) => step / 10
                        ),
                        outputRange: Array.from(
                          { length: 11 },
                          (_, step) =>
                            0.65 + 0.35 * Math.sin(
                              2 * Math.PI *
                              (step / 10 - index / 5)
                            )
                        ),
                      }),
                }],
              },
            ]}
          />
        ))}
      </View>

      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const makeStyles = (theme: Theme) => StyleSheet.create(
{
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.space.md,
    gap: theme.space.sm,
    backgroundColor: theme.accentSoft,
    borderRadius: theme.radius,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
  },
  bar: {
    width: 10,
    height: 36,
    backgroundColor: theme.accent,
    borderRadius: 3,
    transformOrigin: 'bottom',
  },
  message: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.ink,
    textAlign: 'center',
  },
});
