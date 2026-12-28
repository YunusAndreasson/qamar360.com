/**
 * iOS presents modal routes above the root view, so there the toast is drawn on the window.
 */
import { afterEach, expect, it, jest } from '@jest/globals';
import { act, render, screen, within } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { ToastProvider, useToast } from '@/components/toast';

jest.mock('react-native-screens', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports
  const { View: Overlay } = require('react-native') as typeof import('react-native');
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports
  const React = require('react') as typeof import('react');
  return {
    FullWindowOverlay: (props: { children: ReactNode }) => React.createElement(Overlay, { ...props, testID: 'window-overlay' }),
  };
});
jest.mock('expo-glass-effect', () => ({ GlassView: () => null, isLiquidGlassAvailable: () => false }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('@/components/fade-in-view', () => ({ FadeInView: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/hooks/use-theme', () => ({ useTheme: () => ({}), useEffectiveScheme: () => 'dark' }));
jest.mock('@/lib/haptics', () => ({ haptics: { undo: () => {} } }));

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
  jest.useRealTimers();
});

const mockContext = jest.fn((_show: ReturnType<typeof useToast>['show']) => {});
function Probe() {
  mockContext(useToast().show);
  return createElement(View);
}

async function showUndo() {
  jest.useFakeTimers();
  await render(createElement(ToastProvider, null, createElement(Probe)));
  await act(async () => {
    mockContext.mock.lastCall![0]('Progress reset', 'success', { label: 'Undo', onPress: () => {} });
  });
}

it('draws the toast on the window on iOS, without hiding the screen from VoiceOver', async () => {
  Platform.OS = 'ios';
  await showUndo();
  const overlay = screen.getByTestId('window-overlay');
  expect(within(overlay).getByRole('button', { name: 'Undo' })).toBeTruthy();
  expect(overlay.props.unstable_accessibilityContainerViewIsModal).toBe(false);
});

it('leaves the toast in the root view on Android', async () => {
  Platform.OS = 'android';
  await showUndo();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
  expect(screen.queryByTestId('window-overlay')).toBeNull();
});
