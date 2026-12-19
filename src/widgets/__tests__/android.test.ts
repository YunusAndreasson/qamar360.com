import { afterEach, expect, it, jest } from '@jest/globals';
import { defineTask } from 'expo-task-manager';

import { todayLocalISO } from '@/lib/dates';
import { card } from '@/widgets/card';
import { publish } from '@/widgets/layout';
import { bindWidgets, publishProgress } from '@/widgets/publisher';

jest.mock('react-native', () => ({ Platform: { OS: 'android', select: () => 64 } }));
jest.mock('expo-background-task', () => ({ BackgroundTaskResult: { Success: 1, Failed: 2 } }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('@/lib/geo', () => ({ deviceLocation: () => ({ lat: 0, lon: 0 }) }));
jest.mock('@/widgets/artwork', () => ({
  artwork: async () => 'file:///moon.png',
  pruneArtwork: jest.fn(),
  skyArtwork: async (sky: string) => ({ compact: sky, wide: sky + '-wide' }),
}));
jest.mock('@/widgets/layout', () => ({ publish: jest.fn() }));
jest.mock('@/lib/web-storage', () => {
  let state: unknown;
  return {
    readStoredJSON: () => state,
    writeStoredJSON: (_key: string, value: unknown) => { state = value; },
  };
});

afterEach(() => { jest.useRealTimers(); });

it('refreshes all Android snapshots offline and drops private data on the next day', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-03-20T05:30:00Z'));
  const task = jest.mocked(defineTask).mock.calls[0]![1] as () => Promise<number>;
  bindWidgets('user');
  jest.mocked(publish).mockClear();
  await publishProgress('user', todayLocalISO(), [
    { card: card('today', 'Today', '3 left') },
    { card: card('orbit', 'Month', '90°'), fraction: 0.25 },
  ]);
  const snapshots = jest.mocked(publish);
  expect(snapshots.mock.calls[0]![0][0]?.props.sky?.compact).toBe('blue');
  snapshots.mockClear();
  jest.setSystemTime(new Date('2026-03-20T12:00:00Z'));
  await task();
  expect(snapshots.mock.calls.map(([entries]) => entries[0]!.props.kind)).toEqual(['today', 'orbit', 'moon']);
  for (const [entries] of snapshots.mock.calls) {
    expect(entries).toHaveLength(1);
    expect(entries[0]?.props.sky).toMatchObject({ compact: 'day', wide: 'day-wide' });
  }
  expect(snapshots.mock.calls[0]![0][0]?.props.value).toBe('3 left');
  expect(snapshots.mock.calls[1]![0][0]?.props.value).toBe('90°');
  snapshots.mockClear();
  jest.setSystemTime(new Date('2026-03-21T12:00:00Z'));
  await task();
  expect(JSON.stringify(snapshots.mock.calls)).not.toMatch(/3 left|90°|user/);
});
