import { afterEach, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useDayRead } from '@/hooks/use-day-read';
import { createRefreshGuard } from '@/lib/refresh-guard';

type Result = { data: string[] | null; error: Error | null };
const success = { data: ['done'], error: null };
const failure = { data: null, error: new Error('offline') };
function setup() {
  const guard = createRefreshGuard();
  const load = jest.fn<(_user: string, _day: string, _signal: AbortSignal) => Promise<Result>>();
  const commit = jest.fn<(_rows: string[]) => void>();
  const mount = () => renderHook(
    (day: string) => useDayRead('user', day, false, guard, load, commit),
    { initialProps: '2026-10-18' },
  );
  return { guard, load, commit, mount };
}

afterEach(() => { jest.useRealTimers(); });

it('keeps failed days unresolved until retry and retains a confirmed day on refresh failure', async () => {
  const { load, commit, mount } = setup();
  load.mockResolvedValueOnce(failure).mockResolvedValueOnce(success).mockRejectedValueOnce(failure.error);
  const hook = await mount();
  const refresh = hook.result.current.refresh;
  await act(async () => { await refresh(); });
  expect(hook.result.current).toMatchObject({ ready: false, failed: true });
  await act(async () => { await refresh(); });
  expect(hook.result.current).toMatchObject({ ready: true, failed: false });
  await act(async () => { await refresh(); });
  expect(hook.result.current).toMatchObject({ ready: true, failed: true });
  expect(commit).toHaveBeenCalledTimes(1);
});

it('shares reads and ignores the superseded response even after switching back', async () => {
  const { load, commit, mount } = setup();
  let resolve!: (value: Result) => void;
  load.mockImplementationOnce(() => new Promise((yes) => { resolve = yes; })).mockResolvedValue(success);
  const hook = await mount();
  const refresh = hook.result.current.refresh;
  let first!: Promise<boolean>;
  await act(async () => {
    first = refresh();
    expect(refresh()).toBe(first);
  });
  expect(load).toHaveBeenCalledTimes(1);
  await hook.rerender('2026-10-17');
  expect(load.mock.calls[0]![2].aborted).toBe(true);
  await hook.rerender('2026-10-18');
  await act(async () => { await refresh(); });
  await act(async () => {
    resolve(failure);
    await first;
  });
  expect(commit).toHaveBeenCalledTimes(1);
  expect(hook.result.current).toMatchObject({ ready: true, failed: false });
});

it('times out a stalled request and blocks late publication after retry', async () => {
  jest.useFakeTimers();
  const { load, commit, mount } = setup();
  let resolve!: (value: Result) => void;
  load.mockImplementationOnce(() => new Promise((yes) => { resolve = yes; })).mockResolvedValue(success);
  const hook = await mount();
  await act(async () => { void hook.result.current.refresh(); });
  await act(async () => { jest.advanceTimersByTime(12000); });
  expect(load.mock.calls[0]![2].aborted).toBe(true);
  expect(hook.result.current).toMatchObject({ ready: false, failed: true });
  await act(async () => { await hook.result.current.refresh(); });
  await act(async () => { resolve({ data: [], error: null }); });
  expect(commit).toHaveBeenCalledTimes(1);
  expect(commit).toHaveBeenCalledWith(['done']);
});

it('waits for writes to settle before committing the guarded read', async () => {
  const { guard, load, commit, mount } = setup();
  load.mockResolvedValue(success);
  const hook = await mount();
  guard.begin();
  await act(async () => { void hook.result.current.refresh(); });
  expect(load).not.toHaveBeenCalled();
  await act(async () => { guard.end(); });
  expect(commit).toHaveBeenCalledWith(['done']);
});
