/**
 * Settings and Account: the lunar updates' one switch, which is on only when the updates will arrive,
 * and the rows that depend on whose account it is.
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { Alert } from 'react-native';

import AccountScreen from '@/app/(tabs)/settings/account';
import SettingsScreen from '@/app/(tabs)/settings/index';

const mockNavigate = jest.fn();
const mockSetLunar = jest.fn();
let mockPrefs: Record<string, unknown> = {};
let mockGranted = true;
let mockAskable = false;
let mockProviders: string[] = ['email'];

jest.mock('expo-router', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports
  const { useEffect } = require('react') as typeof import('react');
  return {
    useRouter: () => ({ navigate: mockNavigate }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
jest.mock('@/constants/motion', () => ({ ListPressDelay: 0 }));
jest.mock('@/lib/notifications', () => ({
  notificationsAvailable: true,
  permissionGranted: async () => mockGranted,
  permissionAskable: async () => mockAskable,
  setLunarUpdates: (on: boolean) => mockSetLunar(on),
}));
jest.mock('@/lib/preferences', () => ({ usePreference: (key: string) => mockPrefs[key], setPreference: () => {} }));
jest.mock('@/lib/geo', () => ({ deviceLocation: () => ({ lat: 59.3, lon: 18.1 }) }));
jest.mock('@/lib/analytics', () => ({ analytics: { track: async () => {} } }));
jest.mock('@/lib/browser', () => ({ openBrowser: () => {} }));
jest.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({
    user: { email: 'maryam@example.com', user_metadata: {}, app_metadata: { providers: mockProviders } },
    signOut: async () => {},
    deleteAccount: async () => {},
  }),
}));
jest.mock('@/hooks/use-avatar', () => ({ useAvatar: () => ({ url: null, path: null }) }));
jest.mock('@/hooks/use-day-record', () => ({ useResetProgress: () => async () => {} }));
jest.mock('@/components/toast', () => ({ useToast: () => ({ show: () => {} }) }));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('@/components/avatar', () => ({ Avatar: () => null }));
jest.mock('@/components/settings-menu-row', () => ({ SettingsMenuRow: () => null }));
jest.mock('@/components/app-screen', () => ({ AppScreen: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/ornament/geometric-backdrop', () => ({ GeometricBackdrop: () => null }));
jest.mock('@/components/app-switch', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports
  const RN = require('react-native') as typeof import('react-native');
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports
  const React = require('react') as typeof import('react');
  return {
    AppSwitch: ({ value, onValueChange, label }: { value: boolean; onValueChange: (next: boolean) => void; label: string }) =>
      React.createElement(RN.Pressable, {
        accessible: true,
        accessibilityRole: 'switch',
        accessibilityLabel: label,
        accessibilityState: { checked: value },
        onPress: () => onValueChange(!value),
      }),
  };
});

const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const lunar = () => screen.getByRole('switch', { name: 'Lunar updates' });
const lunarIsOn = () => (lunar().props.accessibilityState as { checked: boolean }).checked;

/** Rendered, with the permission read landed. */
async function open(screenComponent: () => ReactNode) {
  await render(createElement(screenComponent));
  await act(async () => {});
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPrefs = { appearance: 'system', hijriOffset: 0, haptics: true, celebrateDay: true, skyMotion: true, lunarUpdates: true };
  mockGranted = true;
  mockAskable = false;
  mockProviders = ['email'];
});

describe('the lunar updates switch', () => {
  it('is on, naming the next one, when they are wanted and allowed', async () => {
    await open(SettingsScreen);
    expect(lunarIsOn()).toBe(true);
    expect(screen.getByText(/^Next: /)).toBeTruthy();
    await fireEvent.press(lunar());
    expect(mockSetLunar).toHaveBeenCalledWith(false);
  });

  it('is off before the phone has been asked, and goes through the sheet that asks', async () => {
    mockGranted = false;
    mockAskable = true;
    await open(SettingsScreen);
    expect(lunarIsOn()).toBe(false);
    expect(screen.getByText('Four nights a lunar month')).toBeTruthy();
    await fireEvent.press(lunar());
    expect(mockNavigate).toHaveBeenCalledWith('/settings/lunar-updates');
    expect(mockSetLunar).not.toHaveBeenCalled();
  });

  it('is off and says so when the phone blocks them, and leads to its settings', async () => {
    mockGranted = false;
    await open(SettingsScreen);
    expect(lunarIsOn()).toBe(false);
    expect(screen.getByText('Blocked in system settings')).toBeTruthy();
    await fireEvent.press(lunar());
    expect(mockSetLunar).toHaveBeenCalledWith(true);
    expect(alert).toHaveBeenCalledWith('Notifications are off', expect.any(String), expect.any(Array));
  });

  it('switched off by the user, a blocked phone is not the news', async () => {
    mockPrefs.lunarUpdates = false;
    mockGranted = false;
    await open(SettingsScreen);
    expect(lunarIsOn()).toBe(false);
    expect(screen.queryByText('Blocked in system settings')).toBeNull();
  });
});

it('the first row is the account, spoken as one', async () => {
  await open(SettingsScreen);
  await fireEvent.press(screen.getByRole('button', { name: 'Account, Maryam, maryam@example.com' }));
  expect(mockNavigate).toHaveBeenCalledWith('/settings/account');
  expect(screen.queryByText('Delete account')).toBeNull();
});

describe('Account', () => {
  it('has the photo, the password, sign-out and the two acts nobody can undo', async () => {
    await open(AccountScreen);
    for (const label of ['Add a photo', 'Change password', 'Sign out', 'Reset progress', 'Delete account']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });

  it('offers no password change to an account made with Apple or Google', async () => {
    mockProviders = ['google'];
    await open(AccountScreen);
    expect(screen.queryByText('Change password')).toBeNull();
    expect(screen.getByText('Sign out')).toBeTruthy();
  });

  it('asks before it deletes', async () => {
    await open(AccountScreen);
    await fireEvent.press(screen.getByText('Delete account'));
    expect(alert).toHaveBeenCalledWith('Delete account', expect.any(String), expect.any(Array));
  });
});
