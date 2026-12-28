/**
 * In a right-to-left layout (a phone set to Arabic, say) the weeks run from the right, while the
 * scroll offset still counts from the left.
 */
import { afterEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import { I18nManager, View } from 'react-native';

import { WeekBar } from '@/components/week-bar';

jest.mock('@/hooks/use-habits', () => ({
  // Three weeks of record; today is in the last.
  useHabits: () => ({ viewDate: '2026-11-18', today: '2026-11-18', minViewDate: '2026-11-03', setViewDate: () => {} }),
}));
jest.mock('@/hooks/use-day-record', () => ({ useDayRecord: () => ({ rateOn: () => null }) }));
jest.mock('@/lib/preferences', () => ({ usePreference: () => 0 }));
jest.mock('@/lib/haptics', () => ({ haptics: { selection: () => {} } }));
jest.mock('@/hooks/use-theme', () => ({ useTheme: () => ({}) }));
jest.mock('@/components/orbit-mark', () => ({ ORBIT_GLYPH: 32 }));
jest.mock('@/components/day-mark', () => ({
  DayMark: () => null,
  WeekdayLabel: () => null,
  dayAccessibilityLabel: (iso: string) => iso,
}));
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports
  const { View: AnimatedView } = require('react-native') as typeof import('react-native');
  return {
    __esModule: true,
    default: { View: AnimatedView },
    Easing: { bezier: () => (t: number) => t, out: () => (t: number) => t, in: () => (t: number) => t, inOut: () => (t: number) => t },
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => true,
    useSharedValue: (value: number) => ({ get: () => value, set: () => {} }),
    withSpring: (value: unknown) => value,
  };
});

afterEach(() => {
  I18nManager.isRTL = false;
});

const WIDTH = 350;

/** Lays the bar out, then lands the pager `fromLeft` pages from its left end. */
async function swipeTo(fromLeft: number) {
  await render(createElement(View, { testID: 'host' }, createElement(WeekBar)));
  const bar = screen.getByTestId('host').children[0] as ReturnType<typeof screen.getByTestId>;
  await act(async () => {
    await fireEvent(bar, 'layout', { nativeEvent: { layout: { width: WIDTH } } });
  });
  const pager = bar.children[0] as ReturnType<typeof screen.getByTestId>;
  await fireEvent(pager, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: fromLeft * WIDTH, y: 0 } } });
}

/** The days a screen reader is offered: those of the week in view. */
const announced = () => screen.queryAllByRole('button').map((day) => day.props.accessibilityLabel as string);

it('reads the oldest week at the right end of the pager when the layout is right-to-left', async () => {
  I18nManager.isRTL = true;
  await swipeTo(2);
  expect(announced()).toContain('2026-11-03');
  expect(announced()).not.toContain('2026-11-18');
});

it('reads the oldest week at the left end of the pager otherwise', async () => {
  await swipeTo(0);
  expect(announced()).toContain('2026-11-03');
  expect(announced()).not.toContain('2026-11-18');
});
