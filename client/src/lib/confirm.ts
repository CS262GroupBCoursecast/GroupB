import { Alert, Platform } from 'react-native';

/**
 * Asks before an action that cannot be undone. On a phone this is the
 * system dialog; on the web, where Alert shows nothing, it is the browser's
 * own confirm.
 */
export function confirmAction({
  title,
  message,
  confirmText,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmText: string;
  onConfirm: () => void;
}): void {
  if (Platform.OS === 'web') {
    const confirm = (globalThis as { confirm?: (text: string) => boolean }).confirm;
    if (confirm === undefined || confirm(`${title} ${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmText, style: 'destructive', onPress: onConfirm },
  ]);
}
