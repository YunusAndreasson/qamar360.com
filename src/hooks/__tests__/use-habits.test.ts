import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { ANALYTICS_EVENTS } from '@/constants/analytics';
import { DayRecordProvider, useDayRecord, useResetProgress } from '@/hooks/use-day-record';
import { HabitsProvider, useHabits, type Habit } from '@/hooks/use-habits';
import { TasksProvider, useTasks } from '@/hooks/use-tasks';
import type * as Analytics from '@/lib/analytics';
import { haptics } from '@/lib/haptics';
import type * as UnsentMarks from '@/lib/unsent-marks';

const mockSnapshot = jest.fn();
let mockSeed: unknown = null;
let mockAppState: ((state: string) => void) | undefined;
const mockTaskSnapshot = jest.fn();
let mockTasksFailed = false;
let mockTaskSeed: unknown = null;
let mockReadFailed = false;
let mockListFailed = false;
let mockHabitsGate: Promise<void> | null = null;
type WriteResult = { error: (Error & { code?: string }) | null };
const mockOrder = jest.fn<() => Promise<WriteResult>>();
const mockTaskInsert = jest.fn<(row: unknown) => Promise<WriteResult>>();
const mockTaskEdit = jest.fn<(id: unknown, patch: unknown) => Promise<WriteResult>>();
const mockUpsert = jest.fn<(row: unknown) => Promise<WriteResult>>();
const mockDelete = jest.fn<(id: unknown, day: unknown) => Promise<WriteResult>>();
const mockInsert = jest.fn<(rows: Record<string, unknown>[]) => Promise<{ data: Habit[] | null; error: WriteResult['error'] }>>();
const mockEnsureUser = jest.fn<() => Promise<WriteResult>>();
const mockRemove = jest.fn<(table: string, id: unknown) => void>();
let mockLeftover: Promise<void> | null = null;
const mockNote = jest.fn();
const mockSettle = jest.fn();
const mockUser = { id: 'user', email: 'qa@example.test' };
const mockCelebrate = jest.fn();
const mockToast = jest.fn();
const mockTrack = jest.fn((..._args: unknown[]) => Promise.resolve());
const mockRegister = jest.fn((..._args: unknown[]) => Promise.resolve());
const habit = (id: string, patch: Partial<Habit> = {}): Habit => ({
  id, user_id: 'user', name: id, preset_id: null, position: 0,
  created_at: null, updated_at: null, schedule_days: [0, 1, 2, 3, 4, 5, 6],
  hijri_schedule: null, target_count: null, target_unit: null,
  instead_of: null, cue: null, stack_id: null, ...patch,
});
const mockHabits = [
  habit('member', { stack_id: 'stack' }), habit('second', { stack_id: 'stack' }),
  habit('loose'), habit('counted', { target_count: 3 }), habit('skipped'),
];

jest.mock('react-native/Libraries/AppState/AppState', () => ({
  __esModule: true,
  default: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mockAppState = listener;
      return { remove: () => { mockAppState = undefined; } };
    },
  },
}));
jest.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/hooks/use-lunar-updates', () => ({ useLunarUpdates: () => {} }));
jest.mock('@/components/day-complete', () => ({ useDayComplete: () => ({ celebrate: mockCelebrate }) }));
jest.mock('@/components/toast', () => ({ useToast: () => ({ show: mockToast }) }));
jest.mock('@/lib/preferences', () => ({ usePreference: () => 0 }));
jest.mock('@/lib/analytics', () => ({
  ...jest.requireActual<typeof Analytics>('@/lib/analytics'),
  analytics: { track: (...args: unknown[]) => mockTrack(...args), register: (...args: unknown[]) => mockRegister(...args) },
}));
jest.mock('@/lib/completion-reads', () => ({
  fetchCompletionRows: () => Promise.resolve([
    { habit_id: 'second', completed_at: '2026-10-17', status: 'done', count: null },
  ]),
}));
jest.mock('@/lib/tasks-cache', () => ({
  readTasksSnapshot: () => mockTaskSeed, writeTasksSnapshot: (snapshot: unknown) => mockTaskSnapshot(snapshot),
}));
jest.mock('@/lib/habits-cache', () => ({
  readHabitsSnapshot: () => mockSeed, writeHabitsSnapshot: (snapshot: unknown) => mockSnapshot(snapshot),
  readPendingPurges: () => ({ habits: [], habit_stacks: [] }), writePendingPurges: () => {},
}));
jest.mock('@/lib/unsent-marks', () => ({
  ...jest.requireActual<typeof UnsentMarks>('@/lib/unsent-marks'),
  noteUnsentMark: (...args: unknown[]) => mockNote(...args), settleUnsentMark: (...args: unknown[]) => mockSettle(...args),
  hasLeftoverMarks: () => mockLeftover !== null, replayUnsentMarks: () => mockLeftover,
}));
jest.mock('@/lib/haptics', () => ({ haptics: {
  added: jest.fn(), completed: jest.fn(), uncompleted: jest.fn(), stackComplete: jest.fn(),
  celebrate: jest.fn(), selection: jest.fn(),
} }));
jest.mock('@/lib/supabase', () => ({ DUPLICATE_ROW: '23505', supabase: {
  rpc: () => mockOrder(),
  from: (table: string) => {
    const filters = new Map<string, unknown>();
    let deleting = false;
    let patch: unknown;
    let inserting: Record<string, unknown>[] | null = null;
    const query = {
      abortSignal: () => query,
      select: () => query,
      order: () => query,
      or: () => query,
      eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
      upsert: (row: unknown) => table === 'users' ? mockEnsureUser() : mockUpsert(row),
      update: (value: unknown) => { patch = value; return query; },
      insert: (rows: Record<string, unknown>[]) => { inserting = rows; return query; },
      delete: () => { deleting = true; return query; },
      then: (resolve: (value: { data: unknown; error: Error | null }) => unknown) => {
        if (table === 'tasks' && (inserting || patch)) {
          const write = inserting ? mockTaskInsert(inserting) : mockTaskEdit(filters.get('id'), patch);
          return write.then((result) => resolve({ data: null, ...result }));
        }
        if (inserting && table === 'habit_stacks') return resolve({ data: null, error: null });
        if (inserting) return mockInsert(inserting).then(resolve);
        if (deleting && filters.has('id')) mockRemove(table, filters.get('id'));
        if (deleting) return mockDelete(filters.get('habit_id'), filters.get('completed_at')).then((result) => resolve({ data: null, ...result }));
        if (table === 'tasks') {
          const task = { id: 'todo', title: 'Read', due_on: '2026-10-17', done_on: null, position: 0 };
          return Promise.resolve(mockTasksFailed
            ? { data: null, error: new Error('offline') }
            : { data: [task], error: null }).then(resolve);
        }
        if (table === 'habit_completions' && mockReadFailed) {
          return Promise.resolve({ data: null, error: new Error('offline') }).then(resolve);
        }
        if (mockListFailed) return Promise.resolve({ data: null, error: new Error('offline') }).then(resolve);
        const data = table === 'habits' ? mockHabits : table === 'habit_stacks'
          ? [{ id: 'stack', name: 'Stack', moment: 'fajr' }, { id: 'other', name: 'Other' }]
          : [{ habit_id: 'second', status: 'done', count: null }, { habit_id: 'skipped', status: 'skipped', count: null }];
        const gate = table === 'habits' ? mockHabitsGate : null;
        return (gate ?? Promise.resolve()).then(() => ({ data, error: null })).then(resolve);
      },
    };
    return query;
  },
} }));

const wrapper = ({ children }: { children: ReactNode }) => createElement(HabitsProvider, null, children);
const paths = ['toggleAct', 'toggleLoose'] as const;

afterEach(() => { jest.useRealTimers(); });

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 9, 18, 12) });
  mockSeed = null;
  mockTaskSeed = null;
  mockListFailed = false;
  mockLeftover = null;
  mockEnsureUser.mockReset().mockResolvedValue({ error: null });
  mockReadFailed = false;
  mockHabitsGate = null;
  mockTasksFailed = false;
  jest.clearAllMocks();
  mockOrder.mockReset().mockResolvedValue({ error: null });
  mockTaskInsert.mockReset().mockResolvedValue({ error: null });
  mockTaskEdit.mockReset().mockResolvedValue({ error: null });
  mockUpsert.mockReset().mockResolvedValue({ error: null });
  mockDelete.mockReset().mockResolvedValue({ error: null });
});

it.each(paths)('%s records a binary completion and takes it back', async (action) => {
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current[action]('loose'); });
  expect(hook.result.current.completed.has('loose')).toBe(true);
  expect(mockUpsert).toHaveBeenCalledWith({ habit_id: 'loose', user_id: 'user', completed_at: '2026-10-18', status: 'done', count: null });
  await act(async () => { await hook.result.current[action]('loose'); });
  expect(hook.result.current.completed.has('loose')).toBe(false);
  expect(mockDelete).toHaveBeenCalledWith('loose', '2026-10-18');
  expect(haptics.uncompleted).toHaveBeenCalledTimes(1);
});

it.each(paths)('%s counts one unit and ignores excused, missing and temporary rows', async (action) => {
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => {
    await hook.result.current[action]('counted');
    await hook.result.current[action]('skipped');
    await hook.result.current[action]('missing');
    await hook.result.current[action]('temp-pending');
  });
  expect(hook.result.current.counts.get('counted')).toBe(1);
  expect(hook.result.current.completed.has('counted')).toBe(false);
  expect(mockUpsert).toHaveBeenCalledTimes(1);
  expect(mockUpsert).toHaveBeenCalledWith(expect.objectContaining({ status: 'partial', count: 1 }));
});

it.each(paths)('%s prevents duplicate binary writes, rolls back a failure and allows retry', async (action) => {
  let resolve!: (value: WriteResult) => void;
  mockUpsert.mockReturnValueOnce(new Promise((yes) => { resolve = yes; }));
  const hook = await renderHook(useHabits, { wrapper });
  let pending!: Promise<void>;
  await act(async () => {
    pending = hook.result.current[action]('loose');
    await hook.result.current[action]('loose');
  });
  expect(hook.result.current.completed.has('loose')).toBe(true);
  expect(mockUpsert).toHaveBeenCalledTimes(1);
  await act(async () => { resolve({ error: new Error('Offline') }); await pending; });
  expect(hook.result.current.completed.has('loose')).toBe(false);
  expect(hook.result.current.error).toBeTruthy();
  await act(async () => { await hook.result.current[action]('loose'); });
  expect(hook.result.current.completed.has('loose')).toBe(true);
  expect(mockUpsert).toHaveBeenCalledTimes(2);
});

it('the last stack member gets the group confirmation; a loose tick gets the single confirmation', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.toggleAct('member'); });
  expect(haptics.stackComplete).toHaveBeenCalledTimes(1);
  await act(async () => { await hook.result.current.toggleLoose('loose'); });
  expect(haptics.completed).toHaveBeenCalledTimes(2);
  expect(haptics.stackComplete).toHaveBeenCalledTimes(1);
  expect(mockCelebrate).not.toHaveBeenCalled();
});

it('keeps two pending creates distinct even when they start in the same millisecond', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(1234);
  const finish: (() => void)[] = [];
  mockInsert.mockImplementation((rows) => new Promise((resolve) => {
    finish.push(() => resolve({ data: rows.map((row) => habit(String(row.name))), error: null }));
  }));
  try {
    const hook = await renderHook(useHabits, { wrapper });
    let creates!: Promise<Habit[]>[];
    await act(async () => {
      creates = ['first', 'second create'].map((name) => hook.result.current.createHabits([{ name, schedule_days: [0] }]));
    });
    const ids = hook.result.current.habits.filter((h) => h.id.startsWith('temp-')).map((h) => h.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    await act(async () => { finish.forEach((resolve) => resolve()); await Promise.all(creates); });
  } finally {
    clock.mockRestore();
  }
});

it('reads again when a create overlaps the first load, rather than reporting it unavailable', async () => {
  let release!: () => void;
  mockHabitsGate = new Promise((resolve) => { release = resolve; });
  mockInsert.mockResolvedValue({ data: [habit('added')], error: null });
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.createHabits([{ name: 'added', schedule_days: [0] }]); });
  await act(async () => { release(); await jest.advanceTimersByTimeAsync(1000); });
  expect(hook.result.current.structureUnavailable).toBe(false);
  expect(hook.result.current.habits.map((h) => h.id)).toEqual(mockHabits.map((h) => h.id));
});

const tracked = (event: string) => mockTrack.mock.calls.filter(([name]) => name === event).map(([, props]) => props);
const deferredWrite = () => {
  let resolve!: (value: WriteResult) => void;
  const promise = new Promise<WriteResult>((yes) => { resolve = yes; });
  return { promise, resolve };
};

it('counts a Habit Completed only once the tick is saved, and once per habit-day', async () => {
  const write = deferredWrite();
  mockUpsert.mockReturnValueOnce(write.promise);
  const hook = await renderHook(useHabits, { wrapper });
  let tick!: Promise<void>;
  await act(async () => { tick = hook.result.current.toggleLoose('loose'); });
  expect(tracked(ANALYTICS_EVENTS.HABIT_COMPLETED)).toEqual([]);
  await act(async () => { write.resolve({ error: null }); await tick; });
  expect(tracked(ANALYTICS_EVENTS.HABIT_COMPLETED)).toEqual([
    { preset: false, count_goal: false, in_stack: false, today: true },
  ]);
  // Taken back and ticked again: the same habit-day, counted once.
  await act(async () => { await hook.result.current.toggleLoose('loose'); });
  await act(async () => { await hook.result.current.toggleLoose('loose'); });
  expect(tracked(ANALYTICS_EVENTS.HABIT_COMPLETED)).toHaveLength(1);
});

it('a tick that fails to save is no completion', async () => {
  mockUpsert.mockResolvedValueOnce({ error: new Error('Offline') });
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.toggleAct('member'); });
  expect(hook.result.current.completed.has('member')).toBe(false);
  expect(tracked(ANALYTICS_EVENTS.HABIT_COMPLETED)).toEqual([]);
});

it('a count goal is completed by the saved write that meets its target', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  for (let tap = 0; tap < 3; tap++) {
    await act(async () => { await hook.result.current.toggleLoose('counted'); });
    expect(tracked(ANALYTICS_EVENTS.HABIT_COMPLETED)).toHaveLength(tap < 2 ? 0 : 1);
  }
  expect(tracked(ANALYTICS_EVENTS.HABIT_COMPLETED)).toEqual([expect.objectContaining({ count_goal: true })]);
});

it('Habits Added names the screen it came from, and an add with no screen sends nothing', async () => {
  mockInsert.mockImplementation(async (rows) => ({ data: rows.map((row) => habit(String(row.name), { preset_id: null })), error: null }));
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.createHabits([{ name: 'Read', schedule_days: [0] }], { source: 'editor' }); });
  await act(async () => { await hook.result.current.createHabits([{ name: 'Walk', schedule_days: [0] }]); });
  expect(tracked(ANALYTICS_EVENTS.HABITS_ADDED)).toEqual([{ count: 1, presets: 0, source: 'editor' }]);
});

it('Stack Created is sent for a stack the user set out to make, by its source alone', async () => {
  mockInsert.mockImplementation(async () => ({ data: [], error: null }));
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.createStack('Morning', [], { moment: null, source: 'own' }); });
  await act(async () => { await hook.result.current.createStack('Evening', [], { moment: null }); });
  expect(tracked(ANALYTICS_EVENTS.STACK_CREATED)).toEqual([{ source: 'own' }]);
});

it('Habit Skipped is sent once the skip is saved, and not for taking one back', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.skipHabit('member'); });
  await act(async () => { await hook.result.current.skipHabit('member'); });
  expect(tracked(ANALYTICS_EVENTS.HABIT_SKIPPED)).toEqual([{ in_stack: true, today: true }]);
});

it('registers the habit_count bucket once the habits are in', async () => {
  await renderHook(useHabits, { wrapper });
  expect(mockRegister).toHaveBeenCalledWith({ habit_count: '4-9' });
  expect(mockRegister).not.toHaveBeenCalledWith({ habit_count: '0' });
});

it.each([
  [new Date(2026, 2, 29), 23, '2026-03-30'],
  [new Date(2026, 9, 25), 25, '2026-10-26'],
] as const)('follows local midnight from %s across a %i-hour day', async (start, hours, tomorrow) => {
  jest.setSystemTime(start);
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { jest.advanceTimersByTime(hours * 3600000 - 1); });
  expect(hook.result.current.today).not.toBe(tomorrow);
  await act(async () => { jest.advanceTimersByTime(1); });
  expect(hook.result.current).toMatchObject({ today: tomorrow, viewDate: tomorrow });
  await act(async () => { await hook.result.current.toggleLoose('loose'); });
  expect(mockUpsert).toHaveBeenCalledWith(expect.objectContaining({ completed_at: tomorrow }));
});

it('preserves a backfill selection across midnight', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { hook.result.current.setViewDate('2026-10-16'); });
  await act(async () => { jest.advanceTimersByTime(12 * 3600000); });
  expect(hook.result.current).toMatchObject({ today: '2026-10-19', viewDate: '2026-10-16' });
});

it('preserves the badge and snapshot and blocks writes after a day fails until retry', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  const badge = hook.result.current.remainingToday;
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(mockSnapshot).toHaveBeenCalledTimes(1);
  await act(async () => { hook.result.current.setViewDate('2026-10-17'); });
  mockReadFailed = true;
  await act(async () => { hook.result.current.setViewDate('2026-10-18'); });
  await act(async () => {
    hook.result.current.dismissError();
    await hook.result.current.toggleLoose('loose');
    await hook.result.current.toggleAct('counted');
    await hook.result.current.skipHabit('member');
    jest.advanceTimersByTime(5000);
  });
  expect(hook.result.current).toMatchObject({ completionsLoading: true, dayReadFailed: true, remainingToday: badge });
  expect(mockUpsert).not.toHaveBeenCalled();
  expect(mockSnapshot).toHaveBeenCalledTimes(1);
  mockSeed = null;
  mockReadFailed = false;
  mockTasksFailed = false;
  await act(async () => { await hook.result.current.refresh(); });
  expect(hook.result.current).toMatchObject({ completionsLoading: false, dayReadFailed: false });
  expect(hook.result.current.completed.has('second')).toBe(true);
});

it('keeps the weekly orbit when the viewed day read fails', async () => {
  const hook = await renderHook(() => ({ habits: useHabits(), record: useDayRecord() }), {
    wrapper: ({ children }) => createElement(HabitsProvider, null, createElement(DayRecordProvider, null, children)),
  });
  const day = '2026-10-17';
  const rate = hook.result.current.record.rateOn(day);
  expect(rate).toBeGreaterThan(0);
  mockReadFailed = true;
  await act(async () => { hook.result.current.habits.setViewDate(day); });
  expect(hook.result.current.record.rateOn(day)).toBe(rate);
  await act(async () => { await hook.result.current.record.refresh(); });
  expect(hook.result.current.record.rateOn(day)).toBe(rate);
});

it('does not save or tick retained to-dos under an unresolved day', async () => {
  const hook = await renderHook(() => ({ habits: useHabits(), list: useTasks() }), {
    wrapper: ({ children }) => createElement(HabitsProvider, null, createElement(TasksProvider, null, children)),
  });
  await act(async () => { hook.result.current.habits.setViewDate('2026-10-17'); });
  mockTasksFailed = true;
  await act(async () => { hook.result.current.habits.setViewDate('2026-10-18'); });
  expect(hook.result.current.list).toMatchObject({ loading: true, dayReadFailed: true });
  await act(async () => {
    await hook.result.current.list.toggleTask('todo');
    jest.advanceTimersByTime(5000);
  });
  expect(hook.result.current.list.tasks[0]?.done_on).toBeNull();
  expect(mockTaskSnapshot).not.toHaveBeenCalled();
  mockTasksFailed = false;
  await act(async () => { await hook.result.current.list.refresh(); });
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(mockTaskSnapshot).toHaveBeenCalledTimes(1);
});

it('catches up after suspended timers and schedules the following midnight', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  jest.setSystemTime(new Date(2026, 9, 21, 23, 59, 59));
  await act(async () => { mockAppState?.('active'); });
  expect(hook.result.current.viewDate).toBe('2026-10-21');
  await act(async () => { jest.advanceTimersByTime(1000); });
  expect(hook.result.current.viewDate).toBe('2026-10-22');
});

it('keeps a confirmed cold-start snapshot visible through failed revalidation', async () => {
  mockSeed = {
    userId: 'user', day: '2026-10-18', habits: mockHabits, stacks: [],
    completed: ['loose'], skipped: ['member'], counts: [['counted', 2]],
  };
  mockReadFailed = true;
  const hook = await renderHook(useHabits, { wrapper });
  expect(hook.result.current).toMatchObject({ dayReadFailed: true, completionsLoading: false });
  expect(hook.result.current.completed.has('loose')).toBe(true);
  expect(hook.result.current.skipped.has('member')).toBe(true);
  expect(hook.result.current.counts.get('counted')).toBe(2);
  await act(async () => { jest.advanceTimersByTime(5000); });
  expect(mockSnapshot).not.toHaveBeenCalled();
});


const waitForSnapshot = () => act(async () => { jest.advanceTimersByTime(600); });

it('keeps the previous snapshot when a slow check-in is rejected, including after offline restart', async () => {
  const write = deferredWrite();
  mockUpsert.mockReturnValueOnce(write.promise);
  const hook = await renderHook(useHabits, { wrapper });
  await waitForSnapshot();
  let tick!: Promise<void>;
  await act(async () => { tick = hook.result.current.toggleLoose('loose'); });
  await waitForSnapshot();
  expect(mockSnapshot).toHaveBeenCalledTimes(1);
  await act(async () => { write.resolve({ error: new Error('offline') }); await tick; });
  await hook.unmount();
  mockSeed = mockSnapshot.mock.calls.at(-1)?.[0];
  mockReadFailed = true;
  const next = await renderHook(useHabits, { wrapper });
  expect(next.result.current.completed.has('loose')).toBe(false);
  expect(next.result.current.completed.has('second')).toBe(true);
});

it('saves a slow success even when the optimistic value did not change again', async () => {
  const write = deferredWrite();
  mockUpsert.mockReturnValueOnce(write.promise);
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { void hook.result.current.toggleLoose('loose'); });
  await waitForSnapshot();
  expect(mockSnapshot).not.toHaveBeenCalled();
  await act(async () => { write.resolve({ error: null }); });
  await waitForSnapshot();
  expect(mockSnapshot).toHaveBeenCalledWith(expect.objectContaining({ completed: expect.arrayContaining(['loose']) }));
});

it('clears the weekly record, in-memory marks and disk seed only after a successful reset', async () => {
  const hook = await renderHook(() => ({ habits: useHabits(), record: useDayRecord(), reset: useResetProgress() }), {
    wrapper: ({ children }) => createElement(HabitsProvider, null, createElement(DayRecordProvider, null, children)),
  });
  await act(async () => { await hook.result.current.habits.toggleLoose('counted'); });
  await waitForSnapshot();
  mockDelete.mockResolvedValueOnce({ error: new Error('offline') });
  await act(async () => { await expect(hook.result.current.reset()).rejects.toThrow('offline'); });
  expect(mockSnapshot).not.toHaveBeenCalledWith(null);
  expect(hook.result.current.habits.completed.has('second')).toBe(true);
  await act(async () => { await hook.result.current.reset(); });
  expect(mockSnapshot).toHaveBeenLastCalledWith(null);
  expect(hook.result.current.habits.completed.size).toBe(0);
  expect(hook.result.current.habits.skipped.size).toBe(0);
  expect(hook.result.current.habits.counts.size).toBe(0);
  expect(hook.result.current.record.rateOn('2026-10-17')).toBe(0);
  await hook.unmount();
  mockSeed = mockSnapshot.mock.calls.at(-1)?.[0];
  mockReadFailed = true;
  const next = await renderHook(useHabits, { wrapper });
  expect(next.result.current.completed.size).toBe(0);
  expect(next.result.current.skipped.size).toBe(0);
});

it('never resurrects a deleted habit when an earlier reorder fails', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  const write = deferredWrite();
  mockOrder.mockReturnValueOnce(write.promise);
  await act(async () => { void hook.result.current.reorderHabits(['loose', 'member', 'second', 'counted', 'skipped']); });
  await act(async () => { await hook.result.current.deleteHabit('loose'); });
  await act(async () => { write.resolve({ error: new Error('offline') }); });
  expect(hook.result.current.habits.map((h) => h.id)).toEqual(['member', 'second', 'counted', 'skipped']);
});

it.each([false, true])('restores a last act and its moment on Undo (new destination: %s)', async (created) => {
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.moveHabit('member', { toStackId: 'other' }); });
  let destination = 'other';
  await act(async () => {
    if (created) destination = (await hook.result.current.createStack('New', []))!;
    await hook.result.current.moveToStackWithUndo('second', destination, created);
  });
  expect(hook.result.current.stacks.some((s) => s.id === 'stack')).toBe(false);
  const undo = mockToast.mock.calls.at(-1)?.[2] as { onPress: () => void };
  await act(async () => { undo.onPress(); });
  const restored = hook.result.current.stacks.find((s) => s.name === 'Stack');
  expect(restored?.moment).toBe('fajr');
  expect(hook.result.current.habits.find((h) => h.id === 'second')?.stack_id).toBe(restored?.id);
  expect(hook.result.current.stacks.some((s) => s.id === destination)).toBe(!created);
});

it('refreshes the badge across midnight without leaving the selected past day', async () => {
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.toggleLoose('loose'); });
  const old = hook.result.current.remainingToday;
  await act(async () => { hook.result.current.setViewDate('2026-10-17'); });
  await act(async () => { jest.advanceTimersByTime(12 * 3600000); });
  expect(hook.result.current.viewDate).toBe('2026-10-17');
  expect(hook.result.current.remainingToday).toBe(old + 1);
  await act(async () => { hook.result.current.setViewDate('2026-10-19'); });
  expect(hook.result.current.remainingToday).toBe(old + 1);
});

it('keeps the editor id and sends the latest title after a slow to-do insert', async () => {
  const hook = await renderHook(useTasks, {
    wrapper: ({ children }) => createElement(HabitsProvider, null, createElement(TasksProvider, null, children)),
  });
  const write = deferredWrite();
  mockTaskInsert.mockReturnValueOnce(write.promise);
  await act(async () => { void hook.result.current.createTask('first'); });
  const id = hook.result.current.tasks.find((t) => t.title === 'first')!.id;
  expect(mockTaskInsert).toHaveBeenCalledWith(expect.objectContaining({ id }));
  await act(async () => {
    await hook.result.current.renameTask(id, 'second');
    await hook.result.current.renameTask(id, 'latest');
  });
  await waitForSnapshot();
  expect(mockTaskSnapshot).not.toHaveBeenCalled();
  expect(mockTaskEdit).not.toHaveBeenCalled();
  await act(async () => { write.resolve({ error: null }); });
  expect(mockTaskEdit).toHaveBeenCalledWith(id, { title: 'latest' });
  expect(hook.result.current.tasks.find((t) => t.id === id)?.title).toBe('latest');
  await waitForSnapshot();
  expect(mockTaskSnapshot).toHaveBeenCalledTimes(1);
});

const failedWrite = (code = '') => ({ error: Object.assign(new Error('write failed'), { code }) });

it('draws a new habit before the account row is confirmed', async () => {
  const account = deferredWrite();
  mockEnsureUser.mockReturnValueOnce(account.promise);
  mockInsert.mockResolvedValue({ data: [habit('saved', { name: 'Read' })], error: null });
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { void hook.result.current.createHabits([{ name: 'Read', schedule_days: [0] }]); });
  expect(hook.result.current.habits.some((h) => h.name === 'Read')).toBe(true);
  await act(async () => { account.resolve({ error: null }); });
  expect(hook.result.current.habits.filter((h) => h.name === 'Read').map((h) => h.id)).toEqual(['saved']);
});

it('an insert the network layer sent twice is saved under the id it was given', async () => {
  mockInsert.mockResolvedValue({ data: null, ...failedWrite('23505') });
  const hook = await renderHook(useHabits, { wrapper });
  let created: Habit[] = [];
  await act(async () => { created = await hook.result.current.createHabits([{ name: 'Read', schedule_days: [0] }]); });
  const sent = mockInsert.mock.calls[0]![0][0]!.id;
  expect(sent).toEqual(expect.any(String));
  expect(created.map((h) => h.id)).toEqual([sent]);
  expect(hook.result.current.habits.find((h) => h.name === 'Read')?.id).toBe(sent);
  expect(hook.result.current.error).toBeNull();
});

it('a create whose answer was lost is taken down again, so adding it once more makes one', async () => {
  mockInsert.mockResolvedValueOnce({ data: null, ...failedWrite() });
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { await hook.result.current.createHabits([{ name: 'Read', schedule_days: [0] }]); });
  expect(mockRemove).toHaveBeenCalledWith('habits', mockInsert.mock.calls[0]![0][0]!.id);
  expect(hook.result.current.error).toBeTruthy();
});

it('shows the habits, but no ticks, from an earlier day while the new one cannot be read', async () => {
  mockSeed = {
    userId: 'user', day: '2026-10-17', habits: mockHabits, stacks: [],
    completed: ['loose'], skipped: ['member'], counts: [['counted', 2]],
  };
  mockReadFailed = true;
  mockListFailed = true;
  const hook = await renderHook(useHabits, { wrapper });
  expect(hook.result.current).toMatchObject({ structureUnavailable: false, completionsLoading: true, dayReadFailed: true });
  expect(hook.result.current.habits).toHaveLength(mockHabits.length);
  expect(hook.result.current.completed.size + hook.result.current.skipped.size + hook.result.current.counts.size).toBe(0);
  await act(async () => { await hook.result.current.toggleLoose('loose'); });
  expect(mockUpsert).not.toHaveBeenCalled();
});

it('shows open to-dos from an earlier day, not yet tickable', async () => {
  mockTaskSeed = { userId: 'user', day: '2026-10-17', tasks: [
    { id: 'open', title: 'Call', due_on: '2026-10-17', done_on: null, position: 0 },
    { id: 'finished', title: 'Pay', due_on: '2026-10-17', done_on: '2026-10-17', position: 1 },
  ] };
  mockTasksFailed = true;
  const hook = await renderHook(useTasks, {
    wrapper: ({ children }) => createElement(HabitsProvider, null, createElement(TasksProvider, null, children)),
  });
  expect(hook.result.current.tasks.map((t) => t.id)).toEqual(['open']);
  expect(hook.result.current.loading).toBe(true);
});

it('keeps a tick on record until its write has an answer', async () => {
  const write = deferredWrite();
  mockUpsert.mockReturnValueOnce(write.promise);
  const hook = await renderHook(useHabits, { wrapper });
  let tick!: Promise<void>;
  await act(async () => { tick = hook.result.current.toggleLoose('loose'); });
  expect(mockNote).toHaveBeenCalledWith('user', 'loose', '2026-10-18', null, { status: 'done', count: null });
  expect(mockSettle).not.toHaveBeenCalled();
  await act(async () => { write.resolve({ error: null }); await tick; });
  expect(mockSettle).toHaveBeenCalledWith('user', 'loose', '2026-10-18');
});

it('a skip over a count still going out keeps the record until the skip is saved', async () => {
  const count = deferredWrite();
  const skip = deferredWrite();
  mockUpsert.mockReturnValueOnce(count.promise).mockReturnValueOnce(skip.promise);
  const hook = await renderHook(useHabits, { wrapper });
  await act(async () => { void hook.result.current.toggleLoose('counted'); });
  await act(async () => { void hook.result.current.skipHabit('counted'); });
  expect(mockNote).toHaveBeenLastCalledWith(
    'user', 'counted', '2026-10-18', { status: 'partial', count: 1 }, { status: 'skipped', count: null },
  );
  await act(async () => { count.resolve({ error: null }); });
  expect(mockSettle).not.toHaveBeenCalled();
  await act(async () => { skip.resolve({ error: null }); });
  expect(mockSettle).toHaveBeenCalledTimes(1);
});

it('reads the day only after the ticks of a killed launch have gone out', async () => {
  let sent!: () => void;
  mockLeftover = new Promise((resolve) => { sent = resolve; });
  const hook = await renderHook(useHabits, { wrapper });
  expect(hook.result.current.completionsLoading).toBe(true);
  await act(async () => { mockLeftover = null; sent(); });
  expect(hook.result.current.completionsLoading).toBe(false);
});

it('a refresh that gets everything clears "Could not load" by itself', async () => {
  mockReadFailed = true;
  mockListFailed = true;
  const hook = await renderHook(useHabits, { wrapper });
  expect(hook.result.current).toMatchObject({ structureUnavailable: true, error: expect.stringContaining('Could not load') });
  mockReadFailed = false;
  mockListFailed = false;
  await act(async () => { await hook.result.current.refresh(); });
  expect(hook.result.current).toMatchObject({ structureUnavailable: false, dayReadFailed: false, error: null });
});
