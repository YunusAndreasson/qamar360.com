import type { TablesInsert } from '@/lib/database.types';
import { newId } from '@/lib/id';
import { supabase } from '@/lib/supabase';
import { readStoredJSON, writeStoredJSON } from '@/lib/web-storage';

/**
 * Ticks, skips and counts still on their way to the server, kept on disk until each has its
 * answer. A tick shows at once, so one the app was killed under looked saved and was gone at the
 * next start; what a previous launch left here is sent then, before the day is read.
 *
 * Sent only over the state it was made on: `from` lists every state the server could have been in
 * when the app went away, and a row in any other state was changed since (on the web, on another
 * phone) and is left alone. Stored for one user, and dropped when that user signs out.
 */

/** A habit-day's row as far as a mark goes, or null for no row. */
export type Mark = { status: string; count: number | null } | null;

type Unsent = { habitId: string; day: string; from: Mark[]; to: Mark; launch: string };
type Stored = { userId: string; marks: Record<string, Unsent> };

const KEY = 'habits.unsentMarks.v1';

/** The habit_completions unique key an upsert conflicts on (one row per habit per day). */
const COMPLETION_CONFLICT = 'habit_id,completed_at';

/** Tells what an earlier launch left behind from the writes this one still has going out. */
const LAUNCH = newId();

const keyOf = (habitId: string, day: string) => `${habitId}|${day}`;
const same = (a: Mark, b: Mark) => a?.status === b?.status && (a?.count ?? null) === (b?.count ?? null);

function read(userId: string): Record<string, Unsent> {
  const stored = readStoredJSON<Stored>(KEY);
  return stored?.userId === userId && stored.marks ? stored.marks : {};
}

function remove(userId: string, key: string): void {
  const marks = read(userId);
  if (!marks[key]) return;
  delete marks[key];
  writeStoredJSON(KEY, { userId, marks });
}

/** Call before a write goes out. A newer mark takes over the one already there for that day. */
export function noteUnsentMark(userId: string, habitId: string, day: string, from: Mark, to: Mark): void {
  const marks = read(userId);
  const earlier = marks[keyOf(habitId, day)];
  // The earlier mark may or may not have landed, so the server can hold either side of it.
  const states = earlier ? [...earlier.from, earlier.to, from] : [from];
  marks[keyOf(habitId, day)] = {
    habitId,
    day,
    from: states.filter((mark, i) => states.findIndex((other) => same(other, mark)) === i),
    to,
    launch: LAUNCH,
  };
  writeStoredJSON(KEY, { userId, marks });
}

/** Call once a write has its answer. A failed one goes too: the screen took it back and said so. */
export const settleUnsentMark = (userId: string, habitId: string, day: string) => remove(userId, keyOf(habitId, day));

export const dropUnsentMarks = () => writeStoredJSON(KEY, null);

const leftBehind = (userId: string) => Object.entries(read(userId)).filter(([, unsent]) => unsent.launch !== LAUNCH);

export const hasLeftoverMarks = (userId: string) => leftBehind(userId).length > 0;

let replaying: Promise<void> | null = null;

/** Send what an earlier launch left behind. What cannot be reached stays for the next try. */
export function replayUnsentMarks(userId: string): Promise<void> {
  replaying ??= replay(userId)
    .catch(() => {})
    .finally(() => {
      replaying = null;
    });
  return replaying;
}

async function replay(userId: string): Promise<void> {
  for (const [key, { habitId, day, from, to }] of leftBehind(userId)) {
    const { data, error } = await supabase
      .from('habit_completions')
      .select('status, count')
      .eq('user_id', userId)
      .eq('habit_id', habitId)
      .eq('completed_at', day)
      .maybeSingle();
    if (error) return;
    // Taken over by a newer tap, or signed out, while the read was away.
    const stillLeft = () => leftBehind(userId).some(([left]) => left === key);
    if (!stillLeft()) continue;
    if (from.some((mark) => same(mark, data))) {
      const failure = await writeOver(userId, habitId, day, data, to);
      // The server's own no (the habit is gone) will be the same next time; anything else may not be.
      if (failure && !/^(22|23|42)/.test(failure.code)) return;
    }
    if (stillLeft()) remove(userId, key);
  }
}

/** Write `to` only if the row still is what was read, so a change made meanwhile wins. */
async function writeOver(userId: string, habitId: string, day: string, now: Mark, to: Mark) {
  const table = supabase.from('habit_completions');
  if (!now) {
    if (!to) return null;
    const row = { habit_id: habitId, user_id: userId, completed_at: day, ...to };
    return (await table.upsert(row, { onConflict: COMPLETION_CONFLICT, ignoreDuplicates: true })).error;
  }
  const write = (to ? table.update(to) : table.delete())
    .eq('user_id', userId)
    .eq('habit_id', habitId)
    .eq('completed_at', day)
    .eq('status', now.status);
  return (await (now.count === null ? write.is('count', null) : write.eq('count', now.count))).error;
}

/** Delete a habit's completion row for a single day (back to "open"). Throws on error. */
export async function deleteCompletion(habitId: string, day: string): Promise<void> {
  if (replaying) await replaying; // or an old mark could land after this one
  const { error } = await supabase
    .from('habit_completions')
    .delete()
    .eq('habit_id', habitId)
    .eq('completed_at', day);
  if (error) throw error;
}

/** Upsert a habit's completion row for a day (one row per habit per day). Throws on error. */
export async function upsertCompletion(row: TablesInsert<'habit_completions'>): Promise<void> {
  if (replaying) await replaying;
  const { error } = await supabase.from('habit_completions').upsert(row, { onConflict: COMPLETION_CONFLICT });
  if (error) throw error;
}
