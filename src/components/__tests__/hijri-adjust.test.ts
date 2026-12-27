import { afterEach, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import HijriAdjustScreen from '@/app/(tabs)/settings/hijri-adjust';
import { hijriParts, localDate } from '@/lib/dates';
import { sunsetOn } from '@/lib/sun';

jest.mock('@/components/form-sheet', () => ({ FormSheet: ({ children }: { children: ReactNode }) => children }));
jest.mock('@/components/selectable-pill', () => ({ SelectablePill: () => null }));
jest.mock('@/lib/geo', () => ({ deviceLocation: () => ({ lat: 59.333, lon: 18.05 }) }));
jest.mock('@/lib/preferences', () => ({ usePreference: (key: string) => key === 'appearance' ? 'system' : key === 'city' ? null : 0 }));
jest.mock('@/lib/haptics', () => ({ haptics: {} }));

afterEach(() => { jest.useRealTimers(); });

it('changes the Hijri preview at Stockholm sunset while Settings stays open', async () => {
  const sunset = sunsetOn('2026-07-18', 59.333, 18.05)!;
  jest.useFakeTimers({ now: sunset.getTime() - 60_000 });
  await render(createElement(HijriAdjustScreen));
  const before = hijriParts('2026-07-18')!;
  const after = hijriParts('2026-07-19')!;
  expect(screen.getByText(`Today is ${before.day} ${before.monthName} ${before.year}`)).toBeTruthy();
  await act(async () => { jest.advanceTimersByTime(120_000); });
  expect(Date.now()).toBeLessThan(localDate('2026-07-19').getTime());
  expect(screen.getByText(`Today is ${after.day} ${after.monthName} ${after.year}`)).toBeTruthy();
});
