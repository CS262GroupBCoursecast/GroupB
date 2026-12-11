import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * #354: whether the student has opened a week on Forecast yet. Until they
 * have, a line under the chart says the bars can be tapped. It is kept on
 * the device, like the look (#251), so the hint does not come back on every
 * visit. Reading is synchronous so the hint never flashes in and out.
 *
 * On the web SecureStore has no storage, so the browser's own is used. If
 * neither can be read, the hint shows; if saving fails, it only comes back
 * on the next visit.
 */
const KEY = 'crunchweek.weekBarOpened';

export type WeekBarHintStorage = {
  opened: () => boolean;
  markOpened: () => void;
};

export const weekBarHintStorage: WeekBarHintStorage = {
  opened: () => {
    try {
      if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) === '1';
      return SecureStore.getItem(KEY) === '1';
    } catch {
      return false;
    }
  },
  markOpened: () => {
    try {
      if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, '1');
      else SecureStore.setItemAsync(KEY, '1').catch(() => {});
    } catch {
      // Not kept: the hint shows again next visit, which does no harm.
    }
  },
};
