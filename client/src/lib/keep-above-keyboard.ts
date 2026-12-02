import React, { useEffect, useRef } from 'react';
import { Keyboard, LayoutChangeEvent, Platform, ScrollView } from 'react-native';

/** Space left between the bottom of the form and the top of the keyboard. */
export const KEYBOARD_GAP = 16;

/**
 * How far to scroll so a form (its top and bottom in the scroll view's
 * content) sits just above the keyboard (#260). `visible` is the height of the
 * scroll view the keyboard leaves uncovered. Never scrolls back up: if the
 * form already shows, the answer is the current offset. A form taller than
 * the space left is scrolled only until its top reaches the top, so the boxes
 * stay in sight.
 */
export function scrollToShow(
  form: { top: number; bottom: number },
  visible: number,
  current: number
): number {
  const wanted = Math.min(form.bottom + KEYBOARD_GAP - visible, form.top);
  return Math.max(current, wanted);
}

/**
 * Keeps a whole form, its button included, above the keyboard while typing
 * (#260). Without it the keyboard opened over the bottom of the form, and the
 * student had to close it to reach the button.
 *
 * Give `scrollRef`, `onScroll` and `onLayout` to the ScrollView, and
 * `onFormLayout` to the form: a direct child of the ScrollView's content.
 * The ScrollView should also have `automaticallyAdjustKeyboardInsets`, so on
 * iOS there is room to scroll the form up.
 */
export function useKeepAboveKeyboard() {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const height = useRef(0);
  const offset = useRef(0);
  const form = useRef<{ y: number; height: number } | null>(null);

  useEffect(() => {
    // iOS reports the keyboard before it moves, so the scroll moves with it.
    // Android resizes the screen for the keyboard first, so the scroll view's
    // own height is already the part left uncovered.
    const event = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const subscription = Keyboard.addListener(event, (e) => {
      if (form.current === null) return;
      const covered = Platform.OS === 'ios' ? e.endCoordinates.height : 0;
      const { y: top, height: h } = form.current;
      const y = scrollToShow({ top, bottom: top + h }, height.current - covered, offset.current);
      if (y > offset.current) scrollRef.current?.scrollTo({ y, animated: true });
    });
    return () => subscription.remove();
  }, []);

  return {
    scrollRef,
    onLayout: (e: LayoutChangeEvent) => {
      height.current = e.nativeEvent.layout.height;
    },
    onScroll: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      offset.current = e.nativeEvent.contentOffset.y;
    },
    onFormLayout: (e: LayoutChangeEvent) => {
      const { y, height: h } = e.nativeEvent.layout;
      form.current = { y, height: h };
    },
  };
}
