import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, renderHook, type RenderHookResult } from '@testing-library/react-native';

import { useLunarUpdates } from '@/hooks/use-lunar-updates';

const mockLoadProgress = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSchedule = jest.fn((_updates: unknown) => Promise.resolve());
const mockCopy = jest.fn((..._args: unknown[]) => ({ title: 'Moon', body: 'Landmark', assetKey: 'moon' }));
let mockFuture = false;
let mockEnabled = true;
let mockOffset = 0;
let mockBackground: ((state: string) => void) | undefined;

jest.mock('react-native/Libraries/AppState/AppState', () => ({
  __esModule: true,
  default: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mockBackground = listener;
      return { remove: () => { mockBackground = undefined; } };
    },
  },
}));
jest.mock('@/lib/geo', () => ({ deviceLocation: () => ({ lat: 0, lon: 0 }) }));
jest.mock('@/lib/load-progress', () => ({ loadProgress: (...args: unknown[]) => mockLoadProgress(...args) }));
jest.mock('@/lib/lunar-schedule', () => ({ planLunarFires: () => [{ at: new Date('2027-01-01'), future: mockFuture }] }));
jest.mock('@/lib/lunar-update', () => ({ lunarUpdateCopy: (...args: unknown[]) => mockCopy(...args) }));
jest.mock('@/lib/notifications', () => ({
  notificationsAvailable: true,
  scheduleLunarUpdates: (...args: unknown[]) => mockSchedule(args[0]),
}));
jest.mock('@/lib/preferences', () => ({
  usePreference: (name: string) => name === 'lunarUpdates' ? mockEnabled : mockOffset,
}));

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const initial = { userId: 'first-user', today: '2026-09-05', doneToday: [], loading: false, progressKey: '0' };
type Props = Parameters<typeof useLunarUpdates>[0];

// RNTL unmounts whatever is still mounted after each test (and sets the act environment).
let hook: RenderHookResult<void, Props>;
beforeEach(() => {
  jest.clearAllMocks();
  mockFuture = false;
  mockEnabled = true;
  mockOffset = 0;
});

async function mount() {
  hook = await renderHook((props: Props) => useLunarUpdates(props), { initialProps: initial });
}

it('schedules a future-only greeting without fetching progress', async () => {
  mockFuture = true;
  await mount();
  expect(mockLoadProgress).not.toHaveBeenCalled();
  expect(mockCopy).toHaveBeenCalledWith(expect.objectContaining({ future: true }), null);
  expect(mockSchedule).toHaveBeenCalledTimes(1);
});

it.each(['disabled', 'signed out', 'user changed', 'day changed', 'offset changed', 'loading', 'unmounted'])(
  'cannot restore stale notifications after %s while its reads are pending',
  async (change) => {
    const old = deferred();
    mockLoadProgress.mockReturnValueOnce(old.promise).mockReturnValue(new Promise(() => {}));
    await mount();
    let props: Props = initial;
    if (change === 'disabled') mockEnabled = false;
    if (change === 'signed out') props = { ...initial, userId: null };
    if (change === 'user changed') props = { ...initial, userId: 'second-user' };
    if (change === 'day changed') props = { ...initial, today: '2026-09-06' };
    if (change === 'offset changed') mockOffset = 1;
    if (change === 'loading') props = { ...initial, loading: true };
    if (change === 'unmounted') await hook.unmount();
    else await hook.rerender(props);
    await act(async () => {
      old.resolve({ month: null });
      mockBackground?.('background');
    });
    expect(mockSchedule.mock.calls.every(([updates]) => Array.isArray(updates) && updates.length === 0)).toBe(true);
  },
);

it('only schedules the newest overlapping rearm', async () => {
  const old = deferred();
  const fresh = deferred();
  mockLoadProgress.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
  await mount();
  await hook.rerender({ ...initial, progressKey: '1' });
  await act(async () => { mockBackground?.('background'); });
  await act(async () => { fresh.resolve({ month: null }); });
  expect(mockSchedule).toHaveBeenCalledTimes(1);
  await act(async () => { old.resolve({ month: null }); });
  expect(mockSchedule).toHaveBeenCalledTimes(1);
});

it('still schedules landmark copy when the progress read fails', async () => {
  mockLoadProgress.mockRejectedValue(new Error('Offline'));
  await mount();
  expect(mockCopy).toHaveBeenCalledWith(expect.anything(), null);
  expect(mockSchedule).toHaveBeenCalledWith([expect.objectContaining({ body: 'Landmark' })]);
});

it('leaves what is armed alone while the habits cannot be read', async () => {
  hook = await renderHook((props: Props) => useLunarUpdates(props), { initialProps: { ...initial, loading: true } });
  await hook.rerender({ ...initial, loading: true, today: '2026-09-06' });
  expect(mockSchedule).not.toHaveBeenCalled();
});

it.each(['disabled', 'signed out', 'unmounted'])('clears what is armed once %s', async (change) => {
  mockLoadProgress.mockResolvedValue({ month: null });
  await mount();
  expect(mockSchedule).not.toHaveBeenCalledWith([]);
  if (change === 'disabled') mockEnabled = false;
  if (change === 'unmounted') await hook.unmount();
  else await hook.rerender(change === 'signed out' ? { ...initial, userId: null } : initial);
  expect(mockSchedule).toHaveBeenLastCalledWith([]);
});
