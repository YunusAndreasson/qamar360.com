/** Ticks the app was killed under: sent at the next start, never over a newer change. */
import { beforeEach, expect, it, jest } from '@jest/globals';

import type * as UnsentMarks from '@/lib/unsent-marks';

type Row = { status: string; count: number | null };
const mockDisk = new Map<string, string>();
const mockTable = new Map<string, Row>();
let mockOffline = false;
let mockRejects = '';
let mockAfterRead: (() => void) | undefined;
const mockWrites: string[] = [];

jest.mock('@/lib/web-storage', () => ({
  readStoredJSON: (key: string) => JSON.parse(mockDisk.get(key) ?? 'null') as unknown,
  writeStoredJSON: (key: string, value: unknown) => { mockDisk.set(key, JSON.stringify(value)); },
}));
// One row per habit-day, filtered the way the queries under test filter.
jest.mock('@/lib/supabase', () => ({ supabase: { from: () => {
  const filters: Record<string, unknown> = {};
  let run: (key: string) => void = () => {};
  const answer = () => {
    if (mockOffline) return { data: null, error: { code: '' } };
    if (mockRejects && run.name !== 'read') return { data: null, error: { code: mockRejects } };
    const key = `${String(filters.habit_id)}|${String(filters.completed_at)}`;
    const row = mockTable.get(key);
    const matches = (['status', 'count'] as const).every((column) => !(column in filters) || row?.[column] === filters[column]);
    if (run.name === 'read') {
      const data = row ?? null;
      mockAfterRead?.();
      return { data, error: null };
    }
    if (matches) run(key);
    return { data: null, error: null };
  };
  const read = () => {};
  const query = {
    select: () => { run = read; return query; },
    eq: (column: string, value: unknown) => { filters[column] = value; return query; },
    is: (column: string, value: unknown) => { filters[column] = value; return query; },
    delete: () => { run = (key) => { if (mockTable.delete(key)) mockWrites.push(`delete ${key}`); }; return query; },
    update: (to: Row) => {
      run = (key) => { if (mockTable.has(key)) { mockTable.set(key, { ...to }); mockWrites.push(`update ${key}`); } };
      return query;
    },
    upsert: (row: Row & { habit_id: string; completed_at: string }, options: { ignoreDuplicates?: boolean }) => {
      filters.habit_id = row.habit_id;
      filters.completed_at = row.completed_at;
      run = (key) => {
        if (options.ignoreDuplicates && mockTable.has(key)) return;
        mockTable.set(key, { status: row.status, count: row.count });
        mockWrites.push(`upsert ${key}`);
      };
      return query;
    },
    maybeSingle: () => query,
    then: (resolve: (value: unknown) => unknown) => Promise.resolve().then(answer).then(resolve),
  };
  return query;
} } }));

/** A fresh start of the app over the same disk. */
function launch(): typeof UnsentMarks {
  let marks!: typeof UnsentMarks;
  jest.isolateModules(() => { marks = jest.requireActual<typeof UnsentMarks>('@/lib/unsent-marks'); });
  return marks;
}

const DAY = '2026-10-18';
const KEY = `habit|${DAY}`;
const done = { status: 'done', count: null };
const skipped = { status: 'skipped', count: null };
const partial = (count: number) => ({ status: 'partial', count });

beforeEach(() => {
  mockDisk.clear();
  mockTable.clear();
  mockWrites.length = 0;
  mockOffline = false;
  mockRejects = '';
  mockAfterRead = undefined;
});

it('sends a tick the app was killed under, once', async () => {
  launch().noteUnsentMark('user', 'habit', DAY, null, done);
  const next = launch();
  expect(next.hasLeftoverMarks('user')).toBe(true);
  await next.replayUnsentMarks('user');
  expect(mockTable.get(KEY)).toEqual(done);
  expect(next.hasLeftoverMarks('user')).toBe(false);
  mockTable.delete(KEY); // taken back later, elsewhere
  await launch().replayUnsentMarks('user');
  expect(mockTable.has(KEY)).toBe(false);
});

it('sends nothing for a write that had its answer, or that this launch still has going out', async () => {
  const app = launch();
  app.noteUnsentMark('user', 'habit', DAY, null, done);
  expect(app.hasLeftoverMarks('user')).toBe(false);
  await app.replayUnsentMarks('user');
  expect(mockWrites).toEqual([]);
  app.settleUnsentMark('user', 'habit', DAY);
  expect(launch().hasLeftoverMarks('user')).toBe(false);
});

it.each([
  ['a tick taken back', done, null, undefined],
  ['a skip over a tick', done, skipped, skipped],
  ['a tick over a skip', skipped, done, done],
])('sends %s', async (_name, from, to, after) => {
  mockTable.set(KEY, from);
  launch().noteUnsentMark('user', 'habit', DAY, from, to);
  await launch().replayUnsentMarks('user');
  expect(mockTable.get(KEY)).toEqual(after);
});

it.each([['before anything landed', null], ['after the first tap landed', partial(1)]])(
  'sends the last of a burst of counts, killed %s', async (_name, server) => {
    if (server) mockTable.set(KEY, server);
    const app = launch();
    app.noteUnsentMark('user', 'habit', DAY, null, partial(1));
    app.noteUnsentMark('user', 'habit', DAY, partial(1), partial(2));
    app.noteUnsentMark('user', 'habit', DAY, partial(2), partial(3));
    await launch().replayUnsentMarks('user');
    expect(mockTable.get(KEY)).toEqual(partial(3));
  },
);

it('leaves a row that was changed elsewhere since', async () => {
  launch().noteUnsentMark('user', 'habit', DAY, null, done);
  mockTable.set(KEY, skipped);
  const next = launch();
  await next.replayUnsentMarks('user');
  expect(mockTable.get(KEY)).toEqual(skipped);
  expect(next.hasLeftoverMarks('user')).toBe(false);
});

it.each([['a new row', null, done, skipped], ['a changed row', done, null, skipped]])(
  'loses to a change that lands between its read and its write (%s)', async (_name, from, to, newer) => {
    if (from) mockTable.set(KEY, from);
    launch().noteUnsentMark('user', 'habit', DAY, from, to);
    mockAfterRead = () => { mockTable.set(KEY, newer); };
    await launch().replayUnsentMarks('user');
    expect(mockTable.get(KEY)).toEqual(newer);
  },
);

it('gives way to a tap on the same day in this launch, and that tap waits its turn', async () => {
  launch().noteUnsentMark('user', 'habit', DAY, null, done);
  const next = launch();
  let tap!: Promise<void>;
  mockAfterRead = () => {
    mockAfterRead = undefined;
    next.noteUnsentMark('user', 'habit', DAY, null, skipped);
    tap = next.upsertCompletion({ habit_id: 'habit', user_id: 'user', completed_at: DAY, ...skipped });
  };
  await next.replayUnsentMarks('user');
  await tap;
  expect(mockWrites).toEqual([`upsert ${KEY}`]);
  expect(mockTable.get(KEY)).toEqual(skipped);
});

it('is never sent for another account, nor after a sign-out', async () => {
  launch().noteUnsentMark('user', 'habit', DAY, null, done);
  await launch().replayUnsentMarks('other');
  expect(mockWrites).toEqual([]);
  mockAfterRead = () => { launch().dropUnsentMarks(); }; // signed out while the replay was reading
  await launch().replayUnsentMarks('user');
  await launch().replayUnsentMarks('user');
  expect(mockWrites).toEqual([]);
});

it('stays for the next try offline, and is given up when the server says no', async () => {
  launch().noteUnsentMark('user', 'habit', DAY, null, done);
  const next = launch();
  mockOffline = true;
  await next.replayUnsentMarks('user');
  expect(next.hasLeftoverMarks('user')).toBe(true);
  mockOffline = false;
  mockRejects = '23503'; // the habit is gone
  await next.replayUnsentMarks('user');
  expect(next.hasLeftoverMarks('user')).toBe(false);
});
