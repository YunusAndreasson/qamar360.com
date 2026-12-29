import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useRecovery } from '@/hooks/use-recovery';

let mockAppState: ((state: string) => void) | undefined;
jest.mock('react-native/Libraries/AppState/AppState', () => ({
  __esModule: true,
  default: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mockAppState = listener;
      return { remove: () => { mockAppState = undefined; } };
    },
  },
}));

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });
const wait = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

it('tries again until the failure is gone, one try at a time', async () => {
  let finish!: () => void;
  const recover = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
  const hook = await renderHook((failed: boolean) => useRecovery(failed, recover), { initialProps: false });
  await wait(60_000);
  expect(recover).not.toHaveBeenCalled();
  await hook.rerender(true);
  await wait(60_000);
  expect(recover).toHaveBeenCalledTimes(1); // the first is still out
  await act(async () => { finish(); });
  await wait(10_000);
  expect(recover).toHaveBeenCalledTimes(2);
  await hook.rerender(false);
  await act(async () => { finish(); });
  await wait(60_000);
  expect(recover).toHaveBeenCalledTimes(2);
});

it('reads again on a return from the background, not after a system dialog', async () => {
  const recover = jest.fn(async () => {});
  await renderHook(() => useRecovery(false, recover));
  await act(async () => { mockAppState?.('inactive'); mockAppState?.('active'); });
  expect(recover).not.toHaveBeenCalled();
  await act(async () => { mockAppState?.('background'); mockAppState?.('active'); });
  expect(recover).toHaveBeenCalledTimes(1);
});
