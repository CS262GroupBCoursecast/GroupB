/**
 * Runs before every test file (package.json "jest.setupFiles").
 *
 * expo-notifications (#250) talks to the phone, and jest-expo's stand-in for
 * it breaks setNotificationHandler, which the root layout calls at start-up.
 * Every test gets this quiet stand-in instead; start-reminders.test.tsx
 * replaces it with its own to check what is scheduled.
 */
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'undetermined', granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied', granted: false, canAskAgain: false })),
  setNotificationChannelAsync: jest.fn(async () => null),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {}),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
}));
