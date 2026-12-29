import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useDayComplete } from '@/components/day-complete';
import { useToast } from '@/components/toast';
import { ANALYTICS_EVENTS, type HabitsAddedSource, type StackCreatedSource } from '@/constants/analytics';
import { useAuth } from '@/hooks/use-auth';
import { useDayChange } from '@/hooks/use-day-change';
import { useDayRead } from '@/hooks/use-day-read';
import { useGuardedMutation } from '@/hooks/use-guarded-mutation';
import { useLatestRef } from '@/hooks/use-latest-ref';
import { useLunarUpdates } from '@/hooks/use-lunar-updates';
import { analytics, habitCountBucket } from '@/lib/analytics';
import { countTakeBack, countTap, type CountStep } from '@/lib/count-goal';
import type { Tables } from '@/lib/database.types';
import { addDaysISO, todayLocalISO, type HijriSchedule } from '@/lib/dates';
import { dayCloseAfter, moonLitFor, openTasksOn, type DayClose } from '@/lib/day-close';
import { orderAfterHabitMove, placementToRestore, type MovePlacement } from '@/lib/drag-order';
import { isExchange } from '@/lib/exchange';
import { readHabitsSnapshot, readPendingPurges, writeHabitsSnapshot, writePendingPurges } from '@/lib/habits-cache';
import { haptics } from '@/lib/haptics';
import { newId } from '@/lib/id';
import { dayOrderPlacement, momentBand, momentOf, type MomentKey } from '@/lib/moments';
import { clashOnMove, moveRefusal } from '@/lib/names';
import { usePreference } from '@/lib/preferences';
import { openUnitsOn, sealableActs } from '@/lib/progress';
import { createRefreshGuard } from '@/lib/refresh-guard';
import type { DayPart } from '@/lib/sun';
import { DUPLICATE_ROW, supabase } from '@/lib/supabase';
import {
  deleteCompletion,
  dropUnsentMarks,
  hasLeftoverMarks,
  noteUnsentMark,
  replayUnsentMarks,
  settleUnsentMark,
  upsertCompletion,
  type Mark,
} from '@/lib/unsent-marks';

/**
 * A habit row, with `hijri_schedule` narrowed from the DB's raw `Json` to the
 * structured {@link HijriSchedule}. Rows fetched from Supabase are cast to this at
 * the query boundary (the column is only ever written as a `HijriSchedule`).
 *
 * `reminder_time` is omitted rather than merely unused: per-habit reminders were replaced by
 * lunar updates, and dropping it from the type here is what lets the app stop touching the
 * column *before* the migration removes it — an app that still wrote it would break the moment
 * the column went, so the two have to be ordered. The `Omit` stays harmless afterwards.
 */
export type Habit = Omit<Tables<'habits'>, 'hijri_schedule' | 'reminder_time'> & {
  hijri_schedule: HijriSchedule | null;
};
/** A named, ordered group of habits — presentation grouping only (see `stack_id`). */
export type HabitStack = Tables<'habit_stacks'>;

/** Editable fields of a habit. */
export type HabitPatch = {
  name?: string;
  schedule_days?: number[];
  /** Set to a {@link HijriSchedule} to make the habit Hijri-scheduled, or `null` for weekly. */
  hijri_schedule?: HijriSchedule | null;
  /** A numeric daily target (a "count goal"), or `null` for a plain binary habit. */
  target_count?: number | null;
  /** Optional unit label shown next to the count ("pages", "cups"); `null` for none. */
  target_unit?: string | null;
  /** The routine this act displaces ("soft drinks") — non-null makes it an *exchange*
   *  (`lib/exchange.ts`). Stored mid-sentence: the row renders it after "Instead of ". */
  instead_of?: string | null;
  /** The situation that fires the urge ("when I sit down to eat") — an exchange's "if" half. */
  cue?: string | null;
};

/** Everything needed to create a habit (name + schedule + optional goal). */
export type HabitCreate = {
  name: string;
  /** Curated catalog row this habit came from. */
  preset_id?: string | null;
  schedule_days: number[];
  /** A Hijri recurrence instead of weekdays; omit/null for a weekly habit. */
  hijri_schedule?: HijriSchedule | null;
  /** A numeric daily target (a "count goal"); omit/null for a plain binary habit. */
  target_count?: number | null;
  /** Optional unit label shown next to the count ("pages", "cups"). */
  target_unit?: string | null;
  /** The routine this act displaces ("soft drinks"). Setting it makes the new habit an
   *  *exchange* — a stackless row ticked on its own, see `lib/exchange.ts`. */
  instead_of?: string | null;
  /** The situation that fires the urge ("when I sit down to eat") — an exchange's "if" half. */
  cue?: string | null;
};

/** How far back the week bar lets you backfill a missed completion. */
const BACKFILL_DAYS = 30;

// Plain-language messages for the failed actions, spelled once so the copy stays consistent
// wherever the same failure is surfaced.
const LOAD_ERROR = 'Could not load your habits. Check your connection and try again.';
const UPDATE_ERROR = 'Could not update that habit. Check your connection.';

/** The blank a day-switch resets the completion sets to (see `goToDay`). Shared, not minted per
 *  switch: every update in this provider is copy-on-write, so these are never mutated — and one
 *  stable identity means two steps in a row don't churn the memoized rows a second time. */
const NO_IDS: Set<string> = new Set();
const NO_COUNTS: Map<string, number> = new Map();

/** Safety cap on the first load: if the network (or a stale session) hangs, we flip to a
 *  retryable error instead of spinning forever. Mirrors AuthProvider's `initialized` net. */
const LOAD_TIMEOUT_MS = 12000;

/** Trailing delay before persisting the cold-start snapshot — long enough to sit out a burst
 *  of day switches, short enough that a quick tick-and-background still gets cached. */
const SNAPSHOT_DEBOUNCE_MS = 400;

/**
 * Rewrite the full habit id order so `orderedMemberIds` sit contiguously (in the given
 * order) at the slot of the FIRST ordered member, preserving the order of the rest.
 * Keeps a stack's members adjacent in the single `position` space. Anchoring on the first
 * ordered member (not the earliest-positioned one) is what lets a drag-merge host the new
 * card at the drop target's slot — the target leads `orderedMemberIds` — instead of
 * teleporting it up to the dragged habit's old slot on a downward merge. For an existing
 * stack (whose members are already contiguous) the two anchors coincide.
 */
function groupedOrder(habits: Habit[], orderedMemberIds: string[]): string[] {
  const order = [...habits].sort((a, b) => a.position - b.position).map((h) => h.id);
  const memberSet = new Set(orderedMemberIds);
  const rest = order.filter((id) => !memberSet.has(id));
  const members = orderedMemberIds.filter((id) => order.includes(id));
  // `anchor` indexes the ORIGINAL order, then slices `rest`: only the non-members before it
  // survive the slice, so members between the anchor and list top collapse into the group.
  const anchorIdx = members.length > 0 ? order.indexOf(members[0]!) : -1;
  const anchor = anchorIdx === -1 ? rest.length : anchorIdx;
  return [...rest.slice(0, anchor), ...members, ...rest.slice(anchor)];
}

type HabitsContextValue = {
  /** Habits for the current user, ordered by `position`. */
  habits: Habit[];
  /** The user's habit stacks (named groups). Membership lives on `habit.stack_id`. */
  stacks: HabitStack[];
  /** Ids of habits ticked off for `viewDate` (count goals included once they hit their target). */
  completed: Set<string>;
  /** Ids of habits skipped (legitimately excused) for `viewDate` — excluded from the rate. */
  skipped: Set<string>;
  /** For count-goal habits: the count logged for `viewDate` (habit id → count). */
  counts: Map<string, number>;
  /** True only during the first load. */
  loading: boolean;
  /** True until the selected day has usable data, including after a failed read. */
  completionsLoading: boolean;
  dayReadFailed: boolean;
  structureUnavailable: boolean;
  retryCompletions: () => Promise<boolean>;
  clearCompletionHistory: () => Promise<void>;
  /** Plain-language message for the last failed action, or null. */
  error: string | null;
  /** The real local `YYYY-MM-DD` today (the last day the week bar can pick). */
  today: string;
  /** The day currently shown/edited — `today`, or up to `BACKFILL_DAYS` earlier. */
  viewDate: string;
  /** The earliest day the week bar may pick (`today − BACKFILL_DAYS`). */
  minViewDate: string;
  /** Whether `viewDate` is today. */
  isToday: boolean;
  /**
   * How many *units* of practice are still open for the real today — one per unsealed stack, one
   * per open exchange, one per legacy unanchored act (see {@link openUnitsOn}). Not a count of
   * acts: the stack is what the app tracks and seals, so a five-act morning is one thing left to
   * do, not five. `AppIconBadge` adds the day's open tasks to this for the number on the app icon.
   */
  remainingToday: number;
  dismissError: () => void;
  /** Re-pull habits, stacks, and the viewed day's completions (used when the day regains focus).
   *  Resolves `true` when every fetch succeeded — `load()` uses this to clear a stale
   *  timeout banner; UI callers are free to ignore it. */
  refresh: () => Promise<boolean>;
  /** Re-run the first load, showing the loading state again — the Today error state's "Try again". */
  reload: () => Promise<void>;
  /** Jump to a specific day (clamped to the allowed range). */
  setViewDate: (iso: string) => void;
  /** Create several habits at once (a ready-made stack's acts); returns the new rows. Callers
   *  must land them in a stack — a habit never lives outside one (see `createHabitInStack`).
   *  `source` is the screen the add came from, for `Habits Added`; without one nothing is sent. */
  createHabits: (inputs: HabitCreate[], opts?: { source?: HabitsAddedSource }) => Promise<Habit[]>;
  /** Tick one act **inside a stack** for `viewDate`, or take it back; a count goal counts one
   *  instead, and once met takes one back (`lib/count-goal`). The only way a stack completes: the last open act seals it, and the header ring
   *  fills to the share done meanwhile. A no-op on an excused act. */
  toggleAct: (habitId: string) => Promise<void>;
  /** Tick a **stackless** habit for `viewDate`, or take it back. Serves both things that stand on
   *  their own: an exchange (see `lib/exchange.ts`) and a plain habit with no stack. A no-op on one
   *  that is excused today. Acts inside a stack go through {@link toggleAct} instead — same write,
   *  but the group above them has a seal to reach and a beat of its own to fire. */
  toggleLoose: (habitId: string) => Promise<void>;
  /** Take one back from a count goal's logged count for `viewDate` (the `⋯` sheet's correction). */
  takeOneBack: (habitId: string) => Promise<void>;
  /** Toggle a habit's "skipped" (excused) state for `viewDate`: open/done → skipped, skipped → open. */
  skipHabit: (habitId: string) => Promise<void>;
  /**
   * Edit a habit. A `target_count` change also reconciles the **viewed day's** logged count,
   * which is right when the edit comes from the day itself and wrong when it comes from
   * anywhere else — pass `reconcileViewedDay: false` from screens outside the day view.
   */
  updateHabit: (habitId: string, patch: HabitPatch, opts?: { reconcileViewedDay?: boolean }) => Promise<void>;
  deleteHabit: (habitId: string) => Promise<void>;
  /** Persist a full new habit order (`position = index`) — the commit of the Today list's
   *  drag-reorder and its Move up/down accessibility actions (keep stack members contiguous;
   *  `lib/drag-order`'s unit helpers build a valid order). */
  reorderHabits: (orderedIds: string[]) => Promise<void>;
  /** Create a stack from existing habits (in order) — or, with `[]`, an intentionally empty
   *  stack (the "+ → New stack" flow) that waits on Today for its first member. Returns the new
   *  stack id, or null. Pass `stackId` to use a caller-minted id (so the card can be targeted the
   *  moment it appears — e.g. to animate a drag-merge); otherwise one is generated. `moment`
   *  anchors the stack to an occasion (lib/moments.ts): it wears the moment's emblem and lights
   *  when the moment arrives; the derived day-part band is stored alongside. */
  createStack: (
    name: string,
    orderedMemberIds: string[],
    opts?: { stackId?: string; moment?: MomentKey | null; source?: StackCreatedSource },
  ) => Promise<string | null>;
  /** Rename a stack, re-anchor its moment, and/or set its full ordered membership. Empty
   *  membership deletes it. `moment` present-and-null is an explicit clear (absent = untouched).
   *  Resolves `false` when it was not all saved. */
  updateStack: (
    stackId: string,
    patch: { name?: string; orderedMemberIds?: string[]; moment?: MomentKey | null },
  ) => Promise<boolean>;
  /** Delete a stack. Its members survive as standalone habits — unless `withActs`, which deletes
   *  them, and their history, along with it. */
  deleteStack: (stackId: string, opts?: { withActs?: boolean }) => Promise<void>;
  /** Move one habit into a stack (`toStackId`), out to the top level (`null`), or to a new
   *  slot within its stack — the single mutation behind the Today drag's drop and the tap
   *  paths (the add-to-stack sheet, the member row's "Remove" swipe). `placement` defaults:
   *  into a stack → appended last; out of one → right after its former card. Emptying a
   *  stack deletes that now-memberless shell, unless `keepEmptyShell` (the stack-scoped Add
   *  screen un-adds without pulling the stack out from under itself). A move that would set the
   *  habit beside a same-named one in its new container is refused with a toast (`clashOnMove`). */
  moveHabit: (
    habitId: string,
    target: { toStackId: string | null; placement?: MovePlacement; keepEmptyShell?: boolean },
  ) => Promise<boolean>;
  /** A user-initiated move from either the drag layer or the stack picker. */
  moveToStackWithUndo: (habitId: string, stackId: string, created?: boolean) => Promise<void>;
  /** Create a habit and land it in `stackId` (appended last) — the stack-scoped Add screen's
   *  create path. Falls back to a standalone habit if the stack vanished mid-flight. Resolves
   *  whether the habit was created. */
  createHabitInStack: (input: HabitCreate, stackId: string, opts?: { source?: HabitsAddedSource }) => Promise<boolean>;
};

const HabitsContext = createContext<HabitsContextValue | null>(null);

type HabitsDayCloseSnapshot = Pick<HabitsContextValue, 'habits' | 'completed' | 'skipped'>;

type HabitsTaskBridgeContextValue = {
  viewDate: string;
  today: string;
  /** Event-time read for task completion. Kept stable so habit mutations do not redraw tasks. */
  getDayCloseSnapshot: () => HabitsDayCloseSnapshot;
};

type HabitsSummaryContextValue = {
  remainingToday: number;
  hasHabits: boolean;
};

const HabitsTaskBridgeContext = createContext<HabitsTaskBridgeContextValue | null>(null);
const HabitsSummaryContext = createContext<HabitsSummaryContextValue | null>(null);

/**
 * Persist a batch of position/stack_id changes as ONE write.
 *
 * A reorder or a move renumbers `position` across everything after it, so this is routinely dozens
 * of rows. It used to go out as one UPDATE per row through `Promise.all`, with nothing making them
 * a unit: a partial failure left the table half-reordered while the client rolled itself back to
 * the order the user started from, so the arrangement was quietly scrambled and the only report
 * was "could not save the new order". `apply_habit_order` does the whole batch in one statement —
 * all of it lands or none of it does.
 *
 * Returns whether the batch was persisted. An empty batch is a no-op success.
 */
async function writeHabitOrder(rows: Habit[]): Promise<boolean> {
  const items = rows.map((h) => ({ id: h.id, position: h.position, stack_id: h.stack_id }));
  if (items.length === 0) return true;
  try {
    const { error } = await supabase.rpc('apply_habit_order', { items });
    return !error;
  } catch {
    // A transport failure throws rather than returning an error — without this the rejection
    // escapes the caller entirely: no rollback, no banner, and the order silently diverges from
    // the table while looking saved.
    return false;
  }
}

/**
 * Fire the completion haptics for sealing a stack on `day`: the celebratory, moon-weighted beat
 * when the seal closes the day, otherwise the crisp "done" tap followed by the stack's rounder
 * tail beat.
 */
function celebrateSeal(
  habits: Habit[],
  skipped: Set<string>,
  completed: Set<string>,
  justDoneIds: Set<string>,
  day: string,
): DayClose {
  const close = dayCloseAfter(habits, skipped, completed, justDoneIds, day, openTasksOn(day));
  if (close.dayComplete) {
    haptics.celebrate(moonLitFor(day));
  } else {
    // The press's crisp confirm, then — a beat later, as the card's border blooms — the rounder
    // pulse that marks the group settling together. The day's celebrate owns the moment instead
    // when the seal also closes the day, so the two never double up.
    haptics.completed();
    haptics.stackComplete();
  }
  return close;
}

/**
 * The same close, felt for a single exchange: one crisp confirm and no tail beat. The seal's
 * rounder second pulse means "a group settled together", and an exchange is one claim standing
 * on its own — borrowing that beat would say something untrue about what just happened.
 */
function celebrateHold(
  habits: Habit[],
  skipped: Set<string>,
  completed: Set<string>,
  justDoneIds: Set<string>,
  day: string,
): DayClose {
  const close = dayCloseAfter(habits, skipped, completed, justDoneIds, day, openTasksOn(day));
  if (close.dayComplete) haptics.celebrate(moonLitFor(day));
  else haptics.completed();
  return close;
}

/** Where a count goal stands on a day, as the row shows it: the logged count (absent = nothing
 *  logged, or a done row from before counts existed) and whether it is met. */
type CountState = { count: number | undefined; done: boolean };

/** A habit-day, the unit a count goal's writes are serialised on (one row per habit per day). */
const countKey = (habitId: string, day: string) => `${habitId}|${day}`;

const stateAfter = (step: CountStep): CountState =>
  step.status === 'clear' ? { count: undefined, done: false } : { count: step.count, done: step.status === 'done' };

/** The row a count goal's state stands for. */
const markOf = ({ count, done }: CountState): Mark =>
  done || count != null ? { status: done ? 'done' : 'partial', count: count ?? null } : null;

const SKIPPED: Mark = { status: 'skipped', count: null };

const sameCount = (a: CountState, b: CountState) => a.count === b.count && a.done === b.done;

export function HabitsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  // Seed from the last-known snapshot so a cold start paints real content on the first frame
  // instead of a skeleton (revalidated on mount below). Its habits and stacks hold on any day; its
  // ticks only when the snapshot's day is still today (see habits-cache).
  const [snapshot] = useState(readHabitsSnapshot);
  const seed = snapshot && snapshot.userId === userId ? snapshot : null;
  const daySeed = seed?.day === todayLocalISO() ? seed : null;
  // Cleanup DELETEs a previous session could not land (see `pendingPurges`). Read once, before the
  // seed is used, so those rows are hidden from the very first frame and retried by the first fetch.
  const [persistedPurges] = useState(() => readPendingPurges(userId));

  const [habits, setHabits] = useState<Habit[]>(
    () => seed?.habits.filter((h) => !persistedPurges.habits.includes(h.id)) ?? [],
  );
  const [stacks, setStacks] = useState<HabitStack[]>(
    () => seed?.stacks.filter((s) => !persistedPurges.habit_stacks.includes(s.id)) ?? [],
  );
  const [completed, setCompleted] = useState<Set<string>>(() => new Set(daySeed?.completed));
  const [skipped, setSkipped] = useState<Set<string>>(() => new Set(daySeed?.skipped));
  const [counts, setCounts] = useState<Map<string, number>>(() => new Map(daySeed?.counts));
  const [loading, setLoading] = useState(() => !seed);
  const [habitsReady, setHabitsReady] = useState(!!seed);
  const [stacksReady, setStacksReady] = useState(!!seed);
  // Keep the marks, not the total. A changed schedule or deleted habit can
  // affect the badge even while a historical date is selected.
  const [held, setHeld] = useState({ day: '', done: NO_IDS, skipped: NO_IDS });
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState<string>(() => todayLocalISO());
  const [viewDate, setViewDateState] = useState<string>(() => todayLocalISO());

  // Refs mirror state so async handlers read the latest values without stale closures.
  const habitsRef = useLatestRef(habits);
  const stacksRef = useLatestRef(stacks);
  const completedRef = useLatestRef(completed);
  const skippedRef = useLatestRef(skipped);
  const countsRef = useLatestRef(counts);
  const todayRef = useLatestRef(today);
  const viewDateRef = useLatestRef(viewDate);
  const ensuredUserRow = useRef(false);
  const pending = useRef<Set<string>>(new Set()); // habit ids with an in-flight toggle
  // Bumped by every habits/stacks mutation's optimistic write, and again by {@link
  // useGuardedMutation} when that mutation's server writes settle. fetchHabits/fetchStacks stamp
  // this before their SELECT and discard the result if it changed — otherwise a `refresh()` that
  // overlaps a create/move/etc. can read the DB before the mutation's own writes commit and
  // clobber the optimistic state with that stale row set, with nothing after to correct it.
  const mutationGen = useRef(0);
  // Mutations whose server writes are still open. Stamped by the fetches for the one case the
  // generation cannot see on its own: a mutation that was already running when the SELECT began
  // and is still running when it ends, so the generation never moves while the fetch is in flight.
  const mutationsOpen = useRef(0);
  const [writing, setWriting] = useState(false);
  const [completionGuard] = useState(() => createRefreshGuard(setWriting));
  // The two halves {@link useGuardedMutation} brackets a mutation with. They live here, not in the
  // hook, so the refs they move are ones the React Compiler can see come from `useRef`.
  const beginMutation = useCallback(() => {
    mutationsOpen.current += 1;
    completionGuard.begin();
  }, [completionGuard]);
  const endMutation = useCallback(() => {
    mutationsOpen.current -= 1;
    mutationGen.current += 1;
    completionGuard.end();
  }, [completionGuard]);
  // Rows this session has deleted, kept until the provider goes away.
  //
  // `mutationGen` only catches a SELECT that was ALREADY in flight when the optimistic write
  // landed. A delete's own sequence produces the other order: the row is removed optimistically,
  // the sheet sees it gone and pops itself, Today regains focus and starts a refresh — and only
  // then does the DELETE reach the server. That SELECT stamps the already-bumped generation, sees
  // no change, and applies a row set the delete had not yet been written out of, so the habit
  // reappears and stays. (The same shape as {@link cancelledTempIds}, which fixes the mirror-image
  // race for rows deleted before their INSERT lands — this is that idea for rows the server does
  // already know about.) Filtering the fetch is what makes the delete stick no matter which of the
  // two round-trips wins; the id is dropped again only if the delete itself fails and we restore.
  const deletedHabitIds = useRef<Set<string>>(new Set(persistedPurges.habits));
  const deletedStackIds = useRef<Set<string>>(new Set(persistedPurges.habit_stacks));
  // Server rows this session took down as CLEANUP — a habit whose insert landed after the user
  // cancelled it, a stack shell left by a failed create — whose DELETE didn't make it (offline is
  // the usual reason). They used to be fire-and-forget, so the row came back on the next refresh as
  // something the user never kept. Now each is tombstoned (hidden from every fetch) and its DELETE
  // is retried at the head of the next fetch of its table until one sticks.
  //
  // Both halves are persisted per user (`habits-cache`): held only in memory, a purge still failing
  // when the app was killed was forgotten, and the orphan row came straight back on the next launch.
  // The tombstones above are seeded from the same list, so it stays hidden until the retry lands.
  const pendingPurges = useRef<{ habits: Set<string>; habit_stacks: Set<string> }>({
    habits: new Set(persistedPurges.habits),
    habit_stacks: new Set(persistedPurges.habit_stacks),
  });
  const purgeRow = useCallback(
    async (table: 'habits' | 'habit_stacks', id: string) => {
      (table === 'habits' ? deletedHabitIds : deletedStackIds).current.add(id);
      let failed = true;
      try {
        const { error } = await supabase.from(table).delete().eq('id', id);
        failed = error !== null;
      } catch {
        // A transport throw is the same answer as an error response: still in the table.
      }
      const ids = pendingPurges.current[table];
      if (ids.has(id) === failed) return; // no change to what must survive a restart
      if (failed) ids.add(id);
      else ids.delete(id);
      if (userId) {
        writePendingPurges(userId, {
          habits: [...pendingPurges.current.habits],
          habit_stacks: [...pendingPurges.current.habit_stacks],
        });
      }
    },
    [userId],
  );
  const retryPurges = useCallback(
    async (table: 'habits' | 'habit_stacks') => {
      const ids = [...pendingPurges.current[table]];
      if (ids.length > 0) await Promise.all(ids.map((id) => purgeRow(table, id)));
    },
    [purgeRow],
  );

  // The day-complete celebration overlay (root-mounted). Fired below when a tick closes the live day.
  const { celebrate: showDayComplete } = useDayComplete();
  // A refused move (`runMoveHabit`) says why on the toast every screen already uses for a move's
  // outcome — mounted at the root, above this provider.
  const { show: showToast } = useToast();

  // Whether each table has been read at all yet: until then an overlapped read cannot be dropped.
  const habitsRead = useRef(!!seed);
  const stacksRead = useRef(!!seed);

  const fetchHabits = useCallback(async (): Promise<boolean> => {
    if (!userId) return true;
    await retryPurges('habits');
    for (;;) {
      const gen = mutationGen.current;
      const openAtStart = mutationsOpen.current;
      const { data, error: habitsError } = await supabase
        .from('habits')
        .select('*')
        .eq('user_id', userId)
        .order('position', { ascending: true });
      if (habitsError) {
        setError(LOAD_ERROR);
        return false;
      }
      // A mutation overlapped this SELECT — one started or settled while it ran (the generation
      // moved), or one was already running when it began (`openAtStart`). Either way it may have
      // read the table before that mutation's writes committed, and applying it now would wipe the
      // optimistic change back out with nothing to correct it. The client is already showing what
      // the mutation wrote, so dropping this result is the safe answer; a later refresh reconciles.
      if (mutationGen.current !== gen || openAtStart > 0) {
        if (habitsRead.current) return true;
        // Nothing has been read yet, so there is no screen to keep: read again. Dropping this
        // would leave "Could not load" standing over an add made while the app was loading.
        await new Promise((resolve) => setTimeout(resolve, 400));
        continue;
      }
      habitsRead.current = true;
      setHabitsReady(true);
      setHabits(((data ?? []) as Habit[]).filter((h) => !deletedHabitIds.current.has(h.id)));
      return true;
    }
  }, [userId, retryPurges]);

  const fetchStacks = useCallback(async (): Promise<boolean> => {
    if (!userId) return true;
    await retryPurges('habit_stacks');
    for (;;) {
      const gen = mutationGen.current;
      const openAtStart = mutationsOpen.current;
      const { data, error: stacksError } = await supabase
        .from('habit_stacks')
        .select('*')
        .eq('user_id', userId);
      if (stacksError) {
        setError(LOAD_ERROR);
        return false;
      }
      if (mutationGen.current !== gen || openAtStart > 0) {
        if (stacksRead.current) return true;
        await new Promise((resolve) => setTimeout(resolve, 400));
        continue;
      }
      stacksRead.current = true;
      setStacksReady(true);
      setStacks((data ?? []).filter((s) => !deletedStackIds.current.has(s.id)));
      return true;
    }
  }, [userId, retryPurges]);

  const loadCompletions = useCallback((owner: string, day: string, signal: AbortSignal) =>
    supabase.from('habit_completions')
      .select('habit_id, status, count')
      .eq('user_id', owner)
      .eq('completed_at', day)
      .abortSignal(signal), []);
  const commitCompletions = useCallback((rows: Pick<Tables<'habit_completions'>, 'habit_id' | 'status' | 'count'>[]) => {
    setCompleted(new Set(rows.filter((row) => row.status === 'done').map((row) => row.habit_id)));
    setSkipped(new Set(rows.filter((row) => row.status === 'skipped').map((row) => row.habit_id)));
    setCounts(new Map(rows.flatMap((row) => row.count == null ? [] : [[row.habit_id, row.count] as const])));
  }, []);
  const { ready, failed: dayReadFailed, refresh: readDay } = useDayRead(
    userId, viewDate, !!daySeed, completionGuard, loadCompletions, commitCompletions,
  );
  // Ticks an earlier launch was killed under go out first; the guard holds the read until they have.
  const fetchCompletions = useCallback(() => {
    if (userId && hasLeftoverMarks(userId)) {
      completionGuard.begin();
      void replayUnsentMarks(userId).then(completionGuard.end);
    }
    return readDay();
  }, [userId, completionGuard, readDay]);
  const structureUnavailable = !habitsReady || !stacksReady;
  const completionsLoading = !ready || structureUnavailable;
  const unresolved = useLatestRef(completionsLoading);

  // Re-pull habits, stacks, and the viewed day's completions. Called when the day regains focus so
  // changes made outside this provider (e.g. a progress reset in Settings) appear on return —
  // the same focus-refetch Progress uses.
  const refresh = useCallback(async () => {
    const results = await Promise.all([fetchHabits(), fetchStacks(), fetchCompletions()]);
    const ok = results.every(Boolean);
    // Everything is in, so "Could not load" is no longer true (a newer error from another op stays).
    if (ok) setError((e) => (e === LOAD_ERROR ? null : e));
    return ok;
  }, [fetchHabits, fetchStacks, fetchCompletions]);

  // One full load, raced against a timeout so a hung client (a stale session, a dropped
  // socket) surfaces a retryable error instead of an endless spinner. A late-settling query
  // just refreshes the data harmlessly, and `refresh` then clears the banner it obsoleted.
  // Clears any prior error so a retry starts clean.
  const load = useCallback(async () => {
    setError(null);
    const work = refresh().then(
      (ok) => ok,
      () => false,
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), LOAD_TIMEOUT_MS);
    });
    try {
      if ((await Promise.race([work, timeout])) === 'timeout') {
        setError(LOAD_ERROR);
      }
    } finally {
      clearTimeout(timer);
    }
  }, [refresh]);

  // Re-run the first load on demand (the Today error state's "Try again").
  const reload = useCallback(async () => {
    setLoading(true);
    await load();
    setLoading(false);
  }, [load]);

  // Initial load — habits plus today's completions. This provider mounts at the authed
  // (app) root and remounts on each entry, so the user is fixed for its life.
  useEffect(() => {
    let active = true;
    void (async () => {
      await load();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [load]);

  // Persist a snapshot of the viewed day so the next cold start paints instantly (the mount
  // load above revalidates it). Tagged with `viewDate` — the day these completion sets belong
  // to — so the seed is only trusted next launch when it's still today (see habits-cache).
  // Skipped while the first load is still in flight, so we never cache the empty pre-seed state.
  // Written on a trailing timer, not in the commit itself: the write is a synchronous
  // full-payload stringify + SQLite setItem, and every tick/step lands here — deferring it keeps
  // that cost out of the interaction's frame and coalesces a burst of taps into one write. A
  // snapshot dropped by an unmount mid-window is fine: it's a best-effort cache, revalidated on
  // every launch.
  // Past days cannot seed a launch. Keep today's last confirmed snapshot intact.
  useEffect(() => {
    if (loading || writing || !userId || error || completionsLoading || dayReadFailed || viewDate !== today) return;
    const timer = setTimeout(() => {
      if (!completionGuard.idle()) return;
      writeHabitsSnapshot({
        userId,
        day: viewDate,
        habits,
        stacks,
        completed: [...completed],
        skipped: [...skipped],
        counts: [...counts],
      });
    }, SNAPSHOT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [loading, writing, completionGuard, userId, error, completionsLoading, dayReadFailed, viewDate, today, habits, stacks, completed, skipped, counts]);

  /**
   * Move the view to another day — the ONE way `viewDate` changes (the week bar, the header's
   * Today and the midnight rollover all come through here).
   *
   * The day's ticks/skips/counts are blanked in this same commit, not in an effect keyed on
   * `viewDate` afterwards, and that ordering is load-bearing rather than tidiness. With the
   * blanking one render late, every retained card would briefly paint the DEPARTING day's ticks
   * under the NEW date: a wasted full-list render, a frame of wrong marks, and completion effects
   * observing a false edge before the new day's rows arrive.
   *
   * Sharing one empty Set/Map is safe: every update in this provider is copy-on-write
   * (`new Set(prev)` / `new Map(prev)`), so these are never mutated.
   */
  const goToDay = useCallback(
    (iso: string) => {
      if (iso === viewDateRef.current) return; // already there — no blank, no refetch
      // Leaving today: the sets are about to describe another day, so freeze what the app icon's badge
      // (and the OS app icon behind it) should keep saying about this one.
      if (viewDateRef.current === todayRef.current && !unresolved.current) {
        setHeld({ day: todayRef.current, done: completedRef.current, skipped: skippedRef.current });
      }
      setViewDateState(iso);
      setCompleted(NO_IDS);
      setSkipped(NO_IDS);
      setCounts(NO_COUNTS);
    },
    [completedRef, skippedRef, todayRef, viewDateRef, unresolved],
  );

  // Fetch the newly-viewed day's completions (the mount load covers the first day). `goToDay`
  // has already blanked the sets.
  const didMount = useRef(false);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    void fetchCompletions();
  }, [viewDate, fetchCompletions]);

  useDayChange(todayRef, (now) => {
    if (!userId) return;
    const viewed = viewDateRef.current;
    const min = addDaysISO(now, -BACKFILL_DAYS);
    const next = viewed === todayRef.current || viewed > now ? now : viewed < min ? min : viewed;
    setToday(now);
    void fetchHabits();
    void fetchStacks();
    if (next !== viewed) goToDay(next);
    else void fetchCompletions();
  });

  const hijriOffset = usePreference('hijriOffset');

  // Keep the four lunar updates armed with the month's real figure. The key is a cheap stand-in
  // for "the month's completion moved": the acts done today are exactly what the degrees count,
  // so untick-one-tick-another (equal sizes, equal degrees) rightly reads as no change.
  const doneToday = useMemo(() => (viewDate === today ? [...completed] : []), [viewDate, today, completed]);
  useLunarUpdates({
    userId,
    today,
    doneToday,
    // The scheduler reads its own progress. A day switch must not cancel the
    // existing OS schedule while the checklist waits for a response.
    loading: loading || structureUnavailable,
    // Sorted, so a Map that arrives in a different insertion order after a refetch doesn't read
    // as a change and buy a pointless fetch.
    progressKey: `${habits.length}|${completed.size}|${skipped.size}|${[...counts]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, n]) => `${id}:${n}`)
      .join(',')}`,
  });

  const isToday = viewDate === today;
  // Midnight can arrive while a backfill stays selected. Read the new day's
  // marks independently, without replacing the checklist the user is editing.
  const needToday = !isToday && held.day !== today;
  const commitToday = useCallback((rows: Parameters<typeof commitCompletions>[0]) => {
    setHeld({
      day: today,
      done: new Set(rows.filter((row) => row.status === 'done').map((row) => row.habit_id)),
      skipped: new Set(rows.filter((row) => row.status === 'skipped').map((row) => row.habit_id)),
    });
  }, [today]);
  const { refresh: refreshToday } = useDayRead(
    needToday ? userId : null, today, false, completionGuard, loadCompletions, commitToday,
  );
  useEffect(() => {
    if (needToday) void refreshToday();
  }, [needToday, today, refreshToday]);
  const remainingToday = useMemo(() => {
    if (isToday && !completionsLoading) return openUnitsOn(habits, completed, skipped, today, hijriOffset);
    if (held.day === today) return openUnitsOn(habits, held.done, held.skipped, today, hijriOffset);
    return openUnitsOn(habits, NO_IDS, NO_IDS, today, hijriOffset);
  }, [isToday, completionsLoading, habits, completed, skipped, today, hijriOffset, held]);

  // Drain earlier writes before deleting. Invalidate overlapping reads just as
  // for a toggle, and invalidate the disk seed before reporting success.
  const clearCompletionHistory = useCallback(async () => {
    if (!userId) return;
    await completionGuard.whenIdle();
    completionGuard.begin();
    try {
      const { error: failure } = await supabase.from('habit_completions').delete().eq('user_id', userId);
      if (failure) throw failure;
      writeHabitsSnapshot(null);
      dropUnsentMarks();
      setCompleted(NO_IDS);
      setSkipped(NO_IDS);
      setCounts(NO_COUNTS);
      setHeld({ day: todayRef.current, done: NO_IDS, skipped: NO_IDS });
    } finally {
      completionGuard.end();
    }
  }, [userId, completionGuard, todayRef]);

  // The `users` row backing `habits.user_id` is not auto-created on signup, so
  // self-provision it (idempotently) before the first write.
  const ensureUserRow = useCallback(async () => {
    if (ensuredUserRow.current || !user) return;
    const { error: upsertError } = await supabase
      .from('users')
      .upsert({ id: user.id, email: user.email ?? '' }, { onConflict: 'id', ignoreDuplicates: true });
    if (upsertError) throw upsertError;
    ensuredUserRow.current = true;
  }, [user]);

  const setViewDate = useCallback((iso: string) => {
    const max = todayRef.current;
    const min = addDaysISO(max, -BACKFILL_DAYS);
    goToDay(iso > max ? max : iso < min ? min : iso);
  }, [goToDay, todayRef]);

  /**
   * The beat for a habit just completed on `day` — shared by every path that completes one (a binary
   * tick, inside a stack or on its own, and the count step that reaches its target), so what is
   * felt and what the card shows can never drift apart.
   *
   * Whether this completion is the one that finishes its stack is resolved through `sealableActs`,
   * the same way the card resolves its sealed look: the last open act borrows the seal's rounder
   * tail beat, anything else (an act with acts still standing, a stackless habit, an exchange) gets
   * the single crisp confirm. `completedRef` is mirrored in an effect and so does not yet hold this
   * completion — hence the explicit id. Closing the live day also raises the overlay.
   */
  const celebrateDone = useCallback(
    (habit: Habit, day: string) => {
      const sealsStack =
        !!habit.stack_id &&
        sealableActs(habitsRef.current, skippedRef.current, habit.stack_id, day).every(
          (h) => h.id === habit.id || completedRef.current.has(h.id),
        );
      const res = sealsStack
        ? celebrateSeal(habitsRef.current, skippedRef.current, completedRef.current, new Set([habit.id]), day)
        : celebrateHold(habitsRef.current, skippedRef.current, completedRef.current, new Set([habit.id]), day);
      // `Day Completed` is counted by the overlay itself, the one place every closing path meets.
      if (res.dayComplete && day === todayRef.current) showDayComplete(day, res.doneIds);
    },
    [showDayComplete, completedRef, habitsRef, skippedRef, todayRef],
  );

  /** Habit-days already counted as `Habit Completed` this session, so take-back-and-tick-again
   *  counts once. */
  const completionsTracked = useRef<Set<string>>(new Set());

  /**
   * `Habit Completed`, once the completion is saved — a tick that rolled back never happened —
   * and once per habit-day per session. Which kind of act, never its name.
   */
  const trackCompleted = useCallback(
    (habit: Habit, day: string) => {
      const key = countKey(habit.id, day);
      if (completionsTracked.current.has(key)) return;
      completionsTracked.current.add(key);
      void analytics.track(ANALYTICS_EVENTS.HABIT_COMPLETED, {
        preset: !!habit.preset_id,
        count_goal: (habit.target_count ?? 0) > 0,
        in_stack: !!habit.stack_id,
        today: day === todayRef.current,
      });
    },
    [todayRef],
  );

  // A count goal's row as the user last asked for it, per habit-day, while writes for it are still
  // going out — and the one writer each such habit-day has. See `runCountStep`.
  const countWanted = useRef<Map<string, CountStep>>(new Map());
  const countFlights = useRef<Map<string, Promise<void>>>(new Map());

  /**
   * Where a count goal stands on `day` right now: the latest step still being written, if there is
   * one, else the rendered state. The rendered state alone is not enough — `countsRef` and
   * `completedRef` are mirrored in an effect, so a second tap inside the same frame read the count
   * from before the first and counted the same cup twice.
   */
  const standingCount = useCallback(
    (habitId: string, day: string): CountState => {
      const wanted = countWanted.current.get(countKey(habitId, day));
      if (wanted) return stateAfter(wanted);
      return { count: countsRef.current.get(habitId), done: completedRef.current.has(habitId) };
    },
    [completedRef, countsRef],
  );

  /** Paint a count goal's state for the viewed day (both sets, copy-on-write, untouched if equal). */
  const showCount = useCallback((habitId: string, state: CountState) => {
    setCompleted((prev) => {
      if (prev.has(habitId) === state.done) return prev;
      const next = new Set(prev);
      if (state.done) next.add(habitId);
      else next.delete(habitId);
      return next;
    });
    setCounts((prev) => {
      if (prev.get(habitId) === state.count) return prev;
      const next = new Map(prev);
      if (state.count == null) next.delete(habitId);
      else next.set(habitId, state.count);
      return next;
    });
  }, []);

  /**
   * One step on a count goal for the viewed day: a tap adds one (or, once the goal is met, takes one
   * back), `back` takes one away (see `lib/count-goal.ts` for the rule). Serves a count goal
   * wherever it sits, inside a stack or on its own, so `toggleAct` and `toggleLoose` hand their
   * count goals here and keep the binary write.
   *
   * The tap that reaches the target is the one that completes the habit, so it fires the same beat
   * and day-close a binary tick does ({@link celebrateDone}), and closes a stack when it is the last
   * act standing. A step short of the target writes a 'partial' row, which `creditFor` already
   * counts as count ÷ target.
   *
   * **Every tap counts.** A count goal is one tap per cup, so eight quick taps are the ordinary way
   * to log eight — and the binary rows' "ignore a tap while the last one is in flight" guard used to
   * sit here too, silently recording two or three of them. Now each tap is applied at once: it is
   * read against {@link standingCount} (never the effect-mirrored refs), lands on screen, fires its
   * beat, and records itself as the row's *wanted* state. Writing is left to ONE writer per
   * habit-day — the first tap's call, which loops until what the server holds is what was last
   * asked for (latest wins: three taps during one round-trip are one more write, not three). That
   * call is the one inside `useGuardedMutation`'s bracket for the whole loop, so a refresh still
   * cannot read the table mid-burst and clobber the optimistic count.
   *
   * A failed write rolls the row back to the last state the server confirmed (only if that day is
   * still on screen), drops what was wanted, and raises the banner. A skip or an edit that rewrites
   * the row takes the wanted entry itself (the writer then stops after the write already on the
   * wire, and that op waits for it — see `runSkipHabit`), so the two never land out of order.
   */
  const runCountStep = useCallback(
    async (habitId: string, kind: 'tap' | 'back') => {
      if (!userId || unresolved.current) return;
      if (habitId.startsWith('temp-')) return; // not persisted yet
      // A skip or a target edit is rewriting this row right now; a count written under it could
      // land after it and undo it.
      if (pending.current.has(habitId)) return;
      if (skippedRef.current.has(habitId)) return; // excused: nothing to count

      const habit = habitsRef.current.find((h) => h.id === habitId);
      const target = habit?.target_count;
      if (!habit || target == null || target <= 0) return;

      const day = viewDateRef.current;
      const key = countKey(habitId, day);
      const before = standingCount(habitId, day);
      const step =
        kind === 'tap'
          ? countTap(before.count ?? 0, target, before.done)
          : countTakeBack(before.count ?? 0, target, before.done);
      const after = stateAfter(step);
      if (sameCount(before, after)) return; // nothing to take back

      countWanted.current.set(key, step);
      noteUnsentMark(userId, habitId, day, markOf(before), markOf(after));
      showCount(habitId, after);

      if (after.done && !before.done) celebrateDone(habit, day);
      // A count is not yet a deed done: the light tick of a counter, not the completion beat.
      else if (kind === 'tap' && !before.done) haptics.selection();
      // One taken back — from a met goal by a tap, or from the `⋯` sheet.
      else haptics.uncompleted();

      // Already a writer for this habit-day: it will pick this step up when its write lands.
      if (countFlights.current.has(key)) return;

      const write = async () => {
        let confirmed = before; // what the server holds — the state before this burst began
        for (;;) {
          const wanted = countWanted.current.get(key);
          if (!wanted) return; // a skip/edit took the entry and owns the row now
          if (sameCount(stateAfter(wanted), confirmed)) break; // everything asked for is written
          try {
            if (wanted.status === 'clear') await deleteCompletion(habitId, day);
            else
              await upsertCompletion({
                habit_id: habitId,
                user_id: userId,
                completed_at: day,
                status: wanted.status,
                count: wanted.count,
              });
          } catch {
            // Superseded mid-write (the op that took the entry writes the whole row itself), or the
            // habit was deleted under it: neither leaves anything here to put back.
            if (!countWanted.current.has(key)) return;
            countWanted.current.delete(key);
            settleUnsentMark(userId, habitId, day);
            if (!habitsRef.current.some((h) => h.id === habitId)) return;
            // The day may have changed mid-flight; only roll back if we're still on it.
            if (viewDateRef.current === day) showCount(habitId, confirmed);
            setError(UPDATE_ERROR);
            return;
          }
          confirmed = stateAfter(wanted);
          if (confirmed.done) trackCompleted(habit, day);
        }
        countWanted.current.delete(key);
        settleUnsentMark(userId, habitId, day);
      };
      const flight = write();
      countFlights.current.set(key, flight);
      try {
        await flight;
      } finally {
        countFlights.current.delete(key);
      }
    },
    [userId, unresolved, celebrateDone, trackCompleted, showCount, standingCount, habitsRef, skippedRef, viewDateRef],
  );
  const runTakeOneBack = useCallback((habitId: string) => runCountStep(habitId, 'back'), [runCountStep]);
  const takeOneBack = useGuardedMutation(completionGuard.begin, completionGuard.end, runTakeOneBack);


  /**
   * Tick any habit for the viewed day, or take it back. Count goals delegate to the queued
   * one-unit writer. `celebrateDone` adds the group confirmation only when this closes a stack;
   * loose habits and exchanges keep the single confirmation. Both public entry points use this
   * same guarded write and rollback.
   */
  const runToggleHabit = useCallback(
    async (habitId: string) => {
      if (!userId || unresolved.current) return;
      if (habitId.startsWith('temp-')) return; // not persisted yet
      if (pending.current.has(habitId)) return; // ignore double-taps
      // Excused today: there is nothing to assert. The row renders inert, but a mid-flight skip
      // could still land a tap here, and writing a 'done' over a 'skipped' would silently undo it.
      if (skippedRef.current.has(habitId)) return;

      const act = habitsRef.current.find((h) => h.id === habitId);
      if (!act) return;
      // A count goal is counted, one tap per unit, rather than ticked.
      if ((act.target_count ?? 0) > 0) {
        await runCountStep(habitId, 'tap');
        return;
      }

      const day = viewDateRef.current;
      const wasDone = completedRef.current.has(habitId);
      pending.current.add(habitId);
      const before = markOf({ count: countsRef.current.get(habitId), done: wasDone });
      noteUnsentMark(userId, habitId, day, before, wasDone ? null : { status: 'done', count: null });

      setCompleted((prev) => {
        const next = new Set(prev);
        if (wasDone) next.delete(habitId);
        else next.add(habitId);
        return next;
      });

      // Whether this tick is the one that finishes the group is `celebrateDone`'s to resolve, the
      // same way the card resolves its sealed look.
      if (wasDone) haptics.uncompleted();
      else celebrateDone(act, day);

      try {
        if (wasDone) await deleteCompletion(habitId, day);
        else {
          await upsertCompletion({
            habit_id: habitId,
            user_id: userId,
            completed_at: day,
            status: 'done',
            count: null,
          });
          trackCompleted(act, day);
        }
      } catch {
        // The day may have changed mid-flight; only roll back if we're still on it.
        if (viewDateRef.current === day) {
          setCompleted((prev) => {
            const next = new Set(prev);
            if (wasDone) next.add(habitId);
            else next.delete(habitId);
            return next;
          });
        }
        setError(UPDATE_ERROR);
      } finally {
        pending.current.delete(habitId);
        settleUnsentMark(userId, habitId, day);
      }
    },
    [userId, unresolved, celebrateDone, trackCompleted, completedRef, countsRef, habitsRef, skippedRef, viewDateRef, runCountStep],
  );
  const toggleHabit = useGuardedMutation(completionGuard.begin, completionGuard.end, runToggleHabit);

  // Toggle the day's "skipped" (excused) state for a habit — for legitimate misses
  // (travel, menstruation, …) that shouldn't count against the rate. Mirrors
  // `toggleHabit`: optimistic, single in-flight per habit, rolls back on failure.
  // A skip and a completion are mutually exclusive on the same habit-day (one row),
  // so skipping also clears a prior "done".
  const runSkipHabit = useCallback(
    async (habitId: string) => {
      if (!userId || unresolved.current) return;
      if (habitId.startsWith('temp-')) return; // not persisted yet
      if (pending.current.has(habitId)) return; // ignore double-taps
      pending.current.add(habitId);

      const day = viewDateRef.current;
      const wasSkipped = skippedRef.current.has(habitId);
      // A count goal's latest tap, even one still being written (`runCountStep`), not the
      // effect-mirrored refs alone.
      const { done: wasDone, count: prevCount } = standingCount(habitId, day);
      // A skip rewrites the whole row, so it supersedes a count still going out: taking the wanted
      // entry stops that writer after the write already on the wire, and waiting for that write
      // (below) keeps this one last, so the row ends up skipped rather than re-counted.
      const countKeyed = countKey(habitId, day);
      countWanted.current.delete(countKeyed);
      const countInFlight = countFlights.current.get(countKeyed);
      const before = wasSkipped ? SKIPPED : markOf({ count: prevCount, done: wasDone });
      noteUnsentMark(userId, habitId, day, before, wasSkipped ? null : SKIPPED);

      // Optimistic flip: skipped → open, or open/done → skipped.
      setSkipped((prev) => {
        const next = new Set(prev);
        if (wasSkipped) next.delete(habitId);
        else next.add(habitId);
        return next;
      });
      if (!wasSkipped && wasDone) {
        setCompleted((prev) => {
          const next = new Set(prev);
          next.delete(habitId);
          return next;
        });
      }
      // Skipping a count goal clears its running count for the day (mutually exclusive).
      if (!wasSkipped && prevCount != null) {
        setCounts((prev) => {
          const next = new Map(prev);
          next.delete(habitId);
          return next;
        });
      }

      // A skip is a quiet, neutral state change (not a win) — a light selection tick;
      // un-skipping reuses the "undo" tap.
      if (wasSkipped) haptics.uncompleted();
      else haptics.selection();

      try {
        if (countInFlight) await countInFlight;
        if (wasSkipped) {
          await deleteCompletion(habitId, day);
        } else {
          // Upsert so a prior 'done'/'partial' row for the day is converted to 'skipped'
          // (and any count goal's running count cleared).
          await upsertCompletion({ habit_id: habitId, user_id: userId, completed_at: day, status: 'skipped', count: null });
          // Once saved, like a completion. Where the act sits and which day, never which act.
          void analytics.track(ANALYTICS_EVENTS.HABIT_SKIPPED, {
            in_stack: !!habitsRef.current.find((h) => h.id === habitId)?.stack_id,
            today: day === todayRef.current,
          });
        }
      } catch {
        // The day may have changed mid-flight; only roll back if we're still on it.
        if (viewDateRef.current === day) {
          setSkipped((prev) => {
            const next = new Set(prev);
            if (wasSkipped) next.add(habitId);
            else next.delete(habitId);
            return next;
          });
          if (!wasSkipped && wasDone) {
            setCompleted((prev) => {
              const next = new Set(prev);
              next.add(habitId);
              return next;
            });
          }
          if (!wasSkipped && prevCount != null) {
            setCounts((prev) => {
              const next = new Map(prev);
              next.set(habitId, prevCount);
              return next;
            });
          }
        }
        setError(UPDATE_ERROR);
      } finally {
        pending.current.delete(habitId);
        settleUnsentMark(userId, habitId, day);
      }
    },
    [userId, unresolved, standingCount, habitsRef, skippedRef, todayRef, viewDateRef],
  );
  const skipHabit = useGuardedMutation(completionGuard.begin, completionGuard.end, runSkipHabit);

  // Temp-id rows the user removed while their insert was still in flight. Without this,
  // the insert's success path would swap the (now-deleted) temp row for the server row and
  // resurrect the habit — tap-add then tap-remove would quietly re-add it.
  const cancelledTempIds = useRef<Set<string>>(new Set());

  // Each mutation below is written as `run<Name>` and exported through {@link useGuardedMutation},
  // which brackets its server writes so an overlapping refresh can't apply rows from before them.
  const runCreateHabits = useCallback(
    async (inputs: HabitCreate[], opts?: { source?: HabitsAddedSource }): Promise<Habit[]> => {
      if (!userId) return [];
      const clean = inputs
        .map((input) => ({ ...input, name: input.name.trim() }))
        .filter((input) => input.name.length > 0);
      if (clean.length === 0) return [];

      // One contiguous block of positions, computed once — looping `createHabit`
      // would re-read `habitsRef` before the prior optimistic insert committed and
      // could collide positions (and surface one error banner per habit).
      const base = habitsRef.current.reduce((max, h) => Math.max(max, h.position), -1) + 1;
      const optimistic: Habit[] = clean.map((input, k) => ({
        id: `temp-${newId()}`,
        user_id: userId,
        name: input.name,
        preset_id: input.preset_id ?? null,
        position: base + k,
        created_at: null,
        updated_at: null,
        schedule_days: input.schedule_days,
        hijri_schedule: input.hijri_schedule ?? null,
        target_count: input.target_count ?? null,
        target_unit: input.target_unit ?? null,
        instead_of: input.instead_of ?? null,
        cue: input.cue ?? null,
        stack_id: null,
      }));
      const tempIds = new Set(optimistic.map((o) => o.id));
      // Known here, so a row that was saved without its answer reaching us can be told apart.
      const ids = clean.map(() => newId());
      mutationGen.current += 1;
      setHabits((prev) => [...prev, ...optimistic]);

      try {
        await ensureUserRow();
        const { data, error: insError } = await supabase
          .from('habits')
          .insert(
            clean.map((input, k) => ({
              id: ids[k]!,
              user_id: userId,
              name: input.name,
              preset_id: input.preset_id ?? null,
              position: base + k,
              schedule_days: input.schedule_days,
              hijri_schedule: input.hijri_schedule ?? null,
              target_count: input.target_count ?? null,
              target_unit: input.target_unit ?? null,
              instead_of: input.instead_of ?? null,
              cue: input.cue ?? null,
            })),
          )
          .select();
        if (insError && insError.code !== DUPLICATE_ROW) throw insError;
        const all = insError ? optimistic.map((o, k) => ({ ...o, id: ids[k]! })) : ((data ?? []) as Habit[]);
        // Rows removed while the insert was in flight (matched by position — ids were temp):
        // honor the removals by taking their fresh server rows back down, keep the rest.
        const cancelledPos = new Set(
          optimistic.filter((o) => cancelledTempIds.current.delete(o.id)).map((o) => o.position),
        );
        const persisted = all.filter((p) => {
          if (!cancelledPos.has(p.position)) return true;
          void purgeRow('habits', p.id);
          return false;
        });
        // Swap the temp rows for the persisted ones (real ids), keeping position order.
        setHabits((prev) =>
          [...prev.filter((h) => !tempIds.has(h.id)), ...persisted].sort((a, b) => a.position - b.position),
        );
        // Keep the ref authoritative immediately, so an op chained right after (e.g.
        // `createStack` right after) sees the new rows before the sync effect runs.
        habitsRef.current = [...habitsRef.current.filter((h) => !tempIds.has(h.id)), ...persisted].sort(
          (a, b) => a.position - b.position,
        );
        if (persisted.length > 0 && opts?.source) {
          // Counts and the screen only: a habit's name is the user's own words, and which presets
          // they were would say which practice; neither leaves the device this way.
          void analytics.track(ANALYTICS_EVENTS.HABITS_ADDED, {
            count: persisted.length,
            presets: persisted.filter((h) => !!h.preset_id).length,
            source: opts.source,
          });
        }
        return persisted;
      } catch {
        for (const o of optimistic) cancelledTempIds.current.delete(o.id);
        setHabits((prev) => prev.filter((h) => !tempIds.has(h.id)));
        // Only the answer may have been lost: take down whatever did land, or adding them again
        // would give two of each.
        for (const id of ids) void purgeRow('habits', id);
        setError('Could not add those habits. Check your connection.');
        return [];
      }
    },
    [userId, ensureUserRow, habitsRef, purgeRow],
  );
  const createHabits = useGuardedMutation(beginMutation, endMutation, runCreateHabits);

  const runUpdateHabit = useCallback(
    async (habitId: string, patch: HabitPatch, opts?: { reconcileViewedDay?: boolean }) => {
      if (!userId) return;
      if (habitId.startsWith('temp-')) return; // not persisted yet
      const prev = habitsRef.current.find((h) => h.id === habitId);
      if (!prev) return;

      // Optimistic patch.
      mutationGen.current += 1;
      setHabits((list) => list.map((h) => (h.id === habitId ? { ...h, ...patch } : h)));

      try {
        const { error: updError } = await supabase.from('habits').update(patch).eq('id', habitId);
        if (updError) throw updError;
      } catch {
        setHabits((list) => list.map((h) => (h.id === habitId ? prev : h)));
        setError('Could not save your changes. Check your connection.');
        return;
      }

      // A target_count change must reconcile the viewed day's already-logged count, or the
      // day's row goes stale: lowering the target to (or below) the logged count left the row
      // 'partial' forever — full ring, unstruck label, day uncompletable (the + is disabled at
      // the clamp) — and raising it left a 'done' row below its new target. Mirrors
      // adjustHabitCount's write; silent (an edit, not a tick — no haptics, no celebration).
      if (patch.target_count === undefined) return;
      // The reconcile below rewrites the VIEWED day, which the week bar can have parked up to
      // a month back. That is what you want from the habit editor on the day you are looking at,
      // and data loss anywhere else: a goal accepting its monthly target from another screen
      // has no view of the day at all, and would silently turn a closed day's 'done' row into a
      // 'partial' one — lowering that month's degrees and the goal's own pace.
      if (opts?.reconcileViewedDay === false || unresolved.current) return;
      const day = viewDateRef.current;
      const newTarget = patch.target_count;
      if (skippedRef.current.has(habitId)) return; // excused for the day — nothing to reconcile
      // Reconciled against the latest tap, even one still being written (`runCountStep`). A branch
      // that rewrites the row supersedes that write, as a skip does (`supersedeCount`): the wanted
      // entry is taken so its writer stops after the write on the wire, the write here waits for
      // that one, and `pending` holds new taps off until it lands — so nothing counted under the
      // reconcile can land after it. A row already consistent leaves the writer alone.
      const standing = standingCount(habitId, day);
      const count = standing.count ?? 0;
      const countKeyed = countKey(habitId, day);
      const countInFlight = countFlights.current.get(countKeyed);
      const supersedeCount = () => countWanted.current.delete(countKeyed);
      if (newTarget == null) {
        supersedeCount(); // it no longer counts: stop writing counts for it
        settleUnsentMark(userId, habitId, day);
        // Count goal → binary: the running count no longer means anything on the row.
        if (count > 0) {
          setCounts((prevCounts) => {
            const next = new Map(prevCounts);
            next.delete(habitId);
            return next;
          });
        }
        return;
      }
      if (count <= 0) {
        // Binary → count with the day already ticked: the binary 'done' row (count null) would
        // render greyed-done at "0/N" with a live stepper and credit an unmet target. The old
        // tick doesn't represent N reps — reopen the day (mirrors adjustHabitCount's ≤0 delete).
        if (!standing.done) return; // nothing logged, nothing ticked
        supersedeCount();
        setCompleted((prevDone) => {
          const nextDone = new Set(prevDone);
          nextDone.delete(habitId);
          return nextDone;
        });
        pending.current.add(habitId);
        noteUnsentMark(userId, habitId, day, markOf(standing), null);
        try {
          if (countInFlight) await countInFlight;
          await deleteCompletion(habitId, day);
        } catch {
          if (viewDateRef.current === day) {
            setCompleted((prevDone) => new Set(prevDone).add(habitId));
          }
          setError(UPDATE_ERROR);
        } finally {
          pending.current.delete(habitId);
          settleUnsentMark(userId, habitId, day);
        }
        return;
      }
      const clamped = Math.min(count, newTarget);
      const nowDone = clamped >= newTarget;
      const wasDone = standing.done;
      if (clamped === count && nowDone === wasDone) return; // row already consistent
      supersedeCount();
      if (clamped !== count) {
        setCounts((prevCounts) => new Map(prevCounts).set(habitId, clamped));
      }
      if (nowDone !== wasDone) {
        setCompleted((prevDone) => {
          const next = new Set(prevDone);
          if (nowDone) next.add(habitId);
          else next.delete(habitId);
          return next;
        });
      }
      pending.current.add(habitId);
      noteUnsentMark(userId, habitId, day, markOf(standing), markOf({ count: clamped, done: nowDone }));
      try {
        if (countInFlight) await countInFlight;
        await upsertCompletion({
          habit_id: habitId,
          user_id: userId,
          completed_at: day,
          count: clamped,
          status: nowDone ? 'done' : 'partial',
        });
      } catch {
        // The day may have changed mid-flight; only roll back if we're still on it.
        if (viewDateRef.current === day) {
          if (clamped !== count) {
            setCounts((prevCounts) => new Map(prevCounts).set(habitId, count));
          }
          if (nowDone !== wasDone) {
            setCompleted((prevDone) => {
              const next = new Set(prevDone);
              if (wasDone) next.add(habitId);
              else next.delete(habitId);
              return next;
            });
          }
        }
        setError(UPDATE_ERROR);
      } finally {
        pending.current.delete(habitId);
        settleUnsentMark(userId, habitId, day);
      }
    },
    [userId, unresolved, standingCount, habitsRef, skippedRef, viewDateRef],
  );
  const updateHabit = useGuardedMutation(beginMutation, endMutation, runUpdateHabit);

  const runDeleteHabit = useCallback(
    async (habitId: string) => {
      if (!userId) return;
      const removed = habitsRef.current.find((h) => h.id === habitId);
      if (!removed) return;
      const wasDone = completedRef.current.has(habitId);
      const wasSkipped = skippedRef.current.has(habitId);
      const emptyStackId =
        removed.stack_id &&
        !habitsRef.current.some((h) => h.id !== habitId && h.stack_id === removed.stack_id)
          ? removed.stack_id
          : null;
      const emptyShell = emptyStackId ? stacksRef.current.find((s) => s.id === emptyStackId) : undefined;
      // Put back only the shell this delete took down — a wholesale prevStacks restore would
      // clobber any other stack op that landed while the DELETE was in flight (as `restoreShell`
      // in moveHabit spells out).
      const restoreEmptyShell = () => {
        if (!emptyShell) return;
        setStacks((cur) => (cur.some((s) => s.id === emptyShell.id) ? cur : [...cur, emptyShell]));
      };

      // Optimistic removal. The tombstones keep a refresh that overlaps the DELETE from handing
      // the row back (see `deletedHabitIds`) — the sheet pops the moment this state lands, and the
      // focus-refresh that follows routinely beats the round-trip below.
      mutationGen.current += 1;
      deletedHabitIds.current.add(habitId);
      if (emptyStackId) deletedStackIds.current.add(emptyStackId);
      setHabits((prev) => prev.filter((h) => h.id !== habitId));
      if (emptyStackId) setStacks((prev) => prev.filter((s) => s.id !== emptyStackId));
      setCompleted((prev) => {
        if (!prev.has(habitId)) return prev;
        const next = new Set(prev);
        next.delete(habitId);
        return next;
      });
      setSkipped((prev) => {
        if (!prev.has(habitId)) return prev;
        const next = new Set(prev);
        next.delete(habitId);
        return next;
      });

      if (habitId.startsWith('temp-')) {
        // Never persisted — but its insert may still be in flight; mark it so the insert's
        // success path takes the server row back down instead of resurrecting it.
        cancelledTempIds.current.add(habitId);
        return;
      }

      try {
        const { error: delError } = await supabase.from('habits').delete().eq('id', habitId);
        if (delError) throw delError;
        // Completions cascade-delete via the FK — no manual cleanup needed.
        // If that was a stack's last member, drop the now-empty stack too.
        if (emptyStackId) {
          const { error: stackError } = await supabase.from('habit_stacks').delete().eq('id', emptyStackId);
          if (stackError) {
            deletedStackIds.current.delete(emptyStackId); // it survived — let a refresh show it again
            restoreEmptyShell();
            setError('Deleted the habit, but could not remove its empty stack. Pull down to refresh.');
          }
        }
      } catch {
        // Restore on failure, keeping position order.
        deletedHabitIds.current.delete(habitId);
        if (emptyStackId) deletedStackIds.current.delete(emptyStackId);
        setHabits((prev) => [...prev, removed].sort((a, b) => a.position - b.position));
        restoreEmptyShell();
        if (wasDone) {
          setCompleted((prev) => {
            const next = new Set(prev);
            next.add(habitId);
            return next;
          });
        }
        if (wasSkipped) {
          setSkipped((prev) => {
            const next = new Set(prev);
            next.add(habitId);
            return next;
          });
        }
        setError('Could not delete that habit. Check your connection.');
      }
    },
    [userId, completedRef, habitsRef, skippedRef, stacksRef],
  );
  const deleteHabit = useGuardedMutation(beginMutation, endMutation, runDeleteHabit);

  const runReorderHabits = useCallback(
    async (orderedIds: string[]) => {
      if (!userId) return;
      const prev = habitsRef.current;
      const byId = new Map(prev.map((h) => [h.id, h]));
      const reordered = orderedIds
        .map((id, index) => {
          const h = byId.get(id);
          return h ? { ...h, position: index } : null;
        })
        .filter((h): h is Habit => h !== null);
      if (reordered.length !== prev.length) return; // unknown id — bail rather than corrupt order

      // Optimistic reorder. The ref is synced immediately (mirrors `createStack`/`deleteStack`):
      // `useLatestRef` only mirrors in an effect, so anything chained in the SAME tick — the
      // "Anchored N habits" Undo runs a moveHabit per habit and then lands here — would otherwise
      // recompute from the state as it was before any of them, and quietly drop all but the last.
      mutationGen.current += 1;
      setHabits(reordered);
      habitsRef.current = reordered;

      const persistable = reordered.filter((h) => {
        if (h.id.startsWith('temp-')) return false;
        return byId.get(h.id)?.position !== h.position;
      });
      // One atomic write (see `writeHabitOrder`). A reorder only ever changes positions, but the
      // batch carries each row's unchanged `stack_id` too — the statement sets both columns, so
      // omitting it would blank every membership the reorder touched.
      if (!(await writeHabitOrder(persistable))) {
        // Roll back positions only. Another operation may have removed,
        // renamed or added rows since this request started.
        setHabits((current) => {
          const restored = current.map((row) => {
            const original = byId.get(row.id);
            return original ? { ...row, position: original.position } : row;
          });
          return restored.sort((a, b) => a.position - b.position);
        });
        setError('Could not save the new order. Check your connection.');
      }
    },
    [userId, habitsRef],
  );
  const reorderHabits = useGuardedMutation(beginMutation, endMutation, runReorderHabits);

  // Persist new positions + stack_id for the given habits (optimistic state already set).
  // Mirrors `reorderHabits`' atomic write; also carries the membership change.
  const persistGrouping = useCallback(
    async (rows: Habit[], prevHabits: Habit[]): Promise<boolean> => {
      const prevById = new Map(prevHabits.map((h) => [h.id, h]));
      const persistable = rows.filter((h) => {
        if (h.id.startsWith('temp-')) return false;
        const prev = prevById.get(h.id);
        return prev?.position !== h.position || (prev?.stack_id ?? null) !== (h.stack_id ?? null);
      });
      try {
        if (!(await writeHabitOrder(persistable))) throw new Error('apply_habit_order failed');
        return true;
      } catch {
        // Put back only the rows this grouping actually touched, over whatever state is current —
        // NOT a wholesale `prevHabits` restore, which would also wipe out anything unrelated that
        // landed while these updates were in flight (a tick, a rename, the second half of an Undo
        // that moves a habit straight back). This is the same reasoning `moveHabit`'s
        // `restoreShell` already applies on the stacks side; the habits side was still restoring
        // a whole-list snapshot taken before the move began.
        const before = new Map(persistable.map((h) => [h.id, prevById.get(h.id)]));
        const restored = habitsRef.current
          .map((h) => {
            const was = before.get(h.id);
            return was ? { ...h, position: was.position, stack_id: was.stack_id } : h;
          })
          // Array order and `position` are the same order everywhere else (the fetch sorts by it,
          // every optimistic write renumbers by index), so the restore has to re-sort to keep them
          // from disagreeing.
          .sort((a, b) => a.position - b.position);
        setHabits(restored);
        habitsRef.current = restored;
        return false;
      }
    },
    [habitsRef],
  );

  const runCreateStack = useCallback(
    async (
      name: string,
      orderedMemberIds: string[],
      opts?: { stackId?: string; moment?: MomentKey | null; source?: StackCreatedSource },
    ): Promise<string | null> => {
      if (!userId) return null;
      const cleanName = name.trim();
      const memberIds = orderedMemberIds.filter((id) => !id.startsWith('temp-'));
      if (!cleanName) return null;
      // An explicitly-empty list creates an empty stack (the "+ → New stack" flow); a list
      // that only *became* empty by filtering temp- ids still bails (nothing real to group).
      if (orderedMemberIds.length > 0 && memberIds.length === 0) return null;

      const prevHabits = habitsRef.current;

      // Client-minted id so the card can appear this frame — no round-trip to read a server id, and
      // no temp→real id swap (a swap would remount the card and re-fire its entrance animation). The
      // insert below reuses this id. This keeps drag-to-merge instant: the two rows fold into a card
      // the moment the ghost lands, instead of flashing back to standalone during the insert. A caller
      // that pre-minted the id (to target the card as it appears) passes it through.
      const stackId = opts?.stackId ?? newId();
      const moment = opts?.moment ?? null;
      const stack: HabitStack = {
        id: stackId,
        user_id: userId,
        name: cleanName,
        moment,
        // day_part keeps holding the derived band, so everything banded downstream is unchanged.
        day_part: momentBand(moment),
        created_at: null,
        updated_at: null,
      };

      // Pull members together (in order) and stamp their stack_id, optimistically.
      const orderIds = groupedOrder(prevHabits, memberIds);
      const memberSet = new Set(memberIds);
      const byId = new Map(prevHabits.map((h) => [h.id, h]));
      const next = orderIds
        .map((id, index) => {
          const h = byId.get(id);
          return h ? { ...h, position: index, stack_id: memberSet.has(id) ? stackId : h.stack_id } : null;
        })
        .filter((h): h is Habit => h !== null);
      mutationGen.current += 1;
      setStacks((prev) => [...prev, stack]);
      setHabits(next);
      // Keep the ref authoritative immediately (mirrors `createHabits`), so stack creates
      // chained back-to-back (the starter stacks) each see the previous one's positions.
      habitsRef.current = next;

      // DB writes, correctly ordered: the stack row must exist before members' stack_id FK points at it.
      try {
        await ensureUserRow();
        const { error: insErr } = await supabase
          .from('habit_stacks')
          .insert({ id: stackId, user_id: userId, name: cleanName, moment, day_part: momentBand(moment) });
        if (insErr && insErr.code !== DUPLICATE_ROW) throw insErr;
      } catch {
        setHabits(prevHabits);
        habitsRef.current = prevHabits;
        // Remove just the stack this op added — not a wholesale prevStacks restore, which
        // would clobber any unrelated stack op that landed while the insert was in flight.
        setStacks((cur) => cur.filter((s) => s.id !== stackId));
        void purgeRow('habit_stacks', stackId); // it may have landed with only its answer lost
        setError('Could not create that stack. Check your connection.');
        return null;
      }

      const ok = await persistGrouping(next, prevHabits);
      if (!ok) {
        // persistGrouping already rolled the habits back; undo the stack shell too (local + remote).
        habitsRef.current = prevHabits;
        setStacks((cur) => cur.filter((s) => s.id !== stackId));
        void purgeRow('habit_stacks', stackId);
        setError('Could not create that stack. Check your connection.');
        return null;
      }
      // A caller can move an act into this stack in the same turn, before
      // React has committed the optimistic insert.
      if (!stacksRef.current.some((s) => s.id === stackId) && !deletedStackIds.current.has(stackId)) {
        stacksRef.current = [...stacksRef.current, stack];
      }
      // Only a stack the user set out to make: an Undo re-creating one, or a regrouping, says none.
      // Never its name or moment, which name the practice.
      if (opts?.source) void analytics.track(ANALYTICS_EVENTS.STACK_CREATED, { source: opts.source });
      return stackId;
    },
    [userId, ensureUserRow, persistGrouping, habitsRef, stacksRef, purgeRow],
  );
  const createStack = useGuardedMutation(beginMutation, endMutation, runCreateStack);

  const runDeleteStack = useCallback(
    async (stackId: string, opts?: { withActs?: boolean }) => {
      if (!userId) return;
      const prevHabits = habitsRef.current;
      const prevStacks = stacksRef.current;
      if (!prevStacks.some((s) => s.id === stackId)) return;

      // `withActs` — the second answer the delete prompt offers when a stack still holds acts.
      // Surviving is the right default (a stack is a place, and the deed can move house), but
      // retiring a whole routine shouldn't mean deleting each act by hand afterwards.
      const doomed = opts?.withActs ? prevHabits.filter((h) => h.stack_id === stackId) : [];
      const doomedIds = new Set(doomed.map((h) => h.id));
      const wasDone = doomed.filter((h) => completedRef.current.has(h.id)).map((h) => h.id);
      const wasSkipped = doomed.filter((h) => skippedRef.current.has(h.id)).map((h) => h.id);

      // Optimistic: drop the stack; members revert to standalone (or go down with it). The ref is
      // synced immediately (mirrors createStack/createHabits) so an op chained right after — the
      // merge toast's Undo runs deleteStack + reorderHabits back-to-back — reads the cleared
      // stack_ids instead of re-stamping the deleted stack's id from the stale ref (which left
      // a phantom unit that silently swallowed drag-reorders until the next refetch).
      const next = opts?.withActs
        ? prevHabits.filter((h) => !doomedIds.has(h.id))
        : prevHabits.map((h) => (h.stack_id === stackId ? { ...h, stack_id: null } : h));
      mutationGen.current += 1;
      setStacks((prev) => prev.filter((s) => s.id !== stackId));
      setHabits(next);
      habitsRef.current = next;
      if (doomedIds.size > 0) {
        setCompleted((prev) => new Set([...prev].filter((id) => !doomedIds.has(id))));
        setSkipped((prev) => new Set([...prev].filter((id) => !doomedIds.has(id))));
      }

      // A member that was never persisted can't be deleted by id — mark it so its in-flight
      // insert's success path takes the server row back down instead of resurrecting it (the
      // same handoff deleteHabit makes for a temp- id).
      const realIds: string[] = [];
      for (const h of doomed) {
        if (h.id.startsWith('temp-')) cancelledTempIds.current.add(h.id);
        else realIds.push(h.id);
      }

      // Tombstoned for the same reason as a habit delete: the sheet pops on the optimistic write,
      // and the refresh that follows can read the table before these rows are out of it.
      deletedStackIds.current.add(stackId);
      for (const id of realIds) deletedHabitIds.current.add(id);

      // Targeted, never `setHabits(prevHabits)` / `setStacks(prevStacks)`: those snapshots predate
      // the DELETE's round-trip, and any other edit that landed meanwhile (a rename, a reorder,
      // another stack's create) would be silently rolled back with it. Only what this delete
      // changed goes back: the stack row, its members' stack_id, and any acts it took down.
      const shell = prevStacks.find((s) => s.id === stackId);
      const memberIds = new Set(prevHabits.filter((h) => h.stack_id === stackId).map((h) => h.id));
      const restore = () => {
        deletedStackIds.current.delete(stackId);
        for (const id of realIds) deletedHabitIds.current.delete(id);
        const cur = habitsRef.current;
        const missing = doomed.filter((d) => !cur.some((h) => h.id === d.id));
        const restored = [
          ...cur.map((h) => (memberIds.has(h.id) && h.stack_id === null ? { ...h, stack_id: stackId } : h)),
          ...missing,
        ].sort((a, b) => a.position - b.position);
        setHabits(restored);
        habitsRef.current = restored;
        if (shell) setStacks((s) => (s.some((x) => x.id === shell.id) ? s : [...s, shell]));
        if (wasDone.length > 0) setCompleted((prev) => new Set([...prev, ...wasDone]));
        if (wasSkipped.length > 0) setSkipped((prev) => new Set([...prev, ...wasSkipped]));
      };

      try {
        // Acts first: deleting the stack row out from under them clears their stack_id (the FK is
        // `on delete set null`), so a failure after that point would strand them as orphans.
        if (realIds.length > 0) {
          const { error: actsErr } = await supabase.from('habits').delete().in('id', realIds);
          if (actsErr) throw actsErr;
          // Their completions cascade-delete via the FK — no manual cleanup needed.
        }
        const { error: delErr } = await supabase.from('habit_stacks').delete().eq('id', stackId);
        if (delErr) {
          // The acts are already gone; putting them back on screen would be a lie. Keep the
          // optimistic state and name what actually survived — an empty shell, which a refresh
          // will show again as a card that can be deleted on its own. Lifting its tombstone is
          // what lets that refresh show it: the stack row is still in the table.
          if (realIds.length > 0) {
            deletedStackIds.current.delete(stackId);
            setError('Deleted the acts, but could not remove the stack. Pull down to refresh.');
            return;
          }
          throw delErr;
        }
        // Surviving members' stack_id is cleared by the FK (on delete set null).
      } catch {
        restore();
        setError('Could not delete that stack. Check your connection.');
      }
    },
    [userId, completedRef, habitsRef, skippedRef, stacksRef],
  );
  const deleteStack = useGuardedMutation(beginMutation, endMutation, runDeleteStack);

  const runUpdateStack = useCallback(
    async (stackId: string, patch: { name?: string; orderedMemberIds?: string[]; moment?: MomentKey | null }) => {
      if (!userId) return false;
      const prevHabits = habitsRef.current;
      const prevStacks = stacksRef.current;
      if (!prevStacks.some((s) => s.id === stackId)) return false;

      const newName = patch.name?.trim();
      // `moment` present-and-null is an explicit un-anchor; absent leaves the anchor alone.
      const hasMoment = 'moment' in patch;
      const memberIds = patch.orderedMemberIds?.filter((id) => !id.startsWith('temp-'));

      // No members left → the stack is meaningless; delete it.
      if (memberIds && memberIds.length === 0) {
        await deleteStack(stackId);
        return true;
      }

      const rowPatch: { name?: string; moment?: MomentKey | null; day_part?: DayPart | null } = {};
      if (newName) rowPatch.name = newName;
      if (hasMoment) {
        rowPatch.moment = patch.moment ?? null;
        rowPatch.day_part = momentBand(patch.moment ?? null);
      }
      const hasRowPatch = Boolean(newName) || hasMoment;

      mutationGen.current += 1;
      if (hasRowPatch) {
        setStacks((prev) => prev.map((s) => (s.id === stackId ? { ...s, ...rowPatch } : s)));
      }

      let next = prevHabits;
      if (memberIds) {
        const memberSet = new Set(memberIds);
        // Stamp new members, clear ex-members of *this* stack, leave others alone.
        const withMembership = prevHabits.map((h) =>
          memberSet.has(h.id)
            ? { ...h, stack_id: stackId }
            : h.stack_id === stackId
              ? { ...h, stack_id: null }
              : h,
        );
        const orderIds = groupedOrder(withMembership, memberIds);
        const byId = new Map(withMembership.map((h) => [h.id, h]));
        next = orderIds
          .map((id, index) => {
            const h = byId.get(id);
            return h ? { ...h, position: index } : null;
          })
          .filter((h): h is Habit => h !== null);
        setHabits(next);
      }

      try {
        if (hasRowPatch) {
          const { error: rowErr } = await supabase.from('habit_stacks').update(rowPatch).eq('id', stackId);
          if (rowErr) throw rowErr;
        }
        if (memberIds && !(await persistGrouping(next, prevHabits))) {
          // persistGrouping rolled the habits back. The row patch (name/moment) already
          // succeeded server-side, so the local stacks keep it — reverting would show a
          // name the server no longer has.
          setError('Could not save the stack. Check your connection.');
          return false;
        }
        return true;
      } catch {
        setHabits(prevHabits);
        // The row update failed: revert just this stack's row patch (a wholesale prevStacks
        // restore would clobber unrelated concurrent stack ops).
        if (hasRowPatch) {
          const prevRow = prevStacks.find((s) => s.id === stackId);
          if (prevRow) setStacks((cur) => cur.map((s) => (s.id === stackId ? prevRow : s)));
        }
        setError('Could not save the stack. Check your connection.');
        return false;
      }
    },
    [userId, deleteStack, persistGrouping, habitsRef, stacksRef],
  );
  const updateStack = useGuardedMutation(beginMutation, endMutation, runUpdateStack);

  // Move a single habit into a stack, out to the top level, or to a new slot within its
  // stack — membership + full re-position in ONE optimistic update and one persisted batch
  // (`orderAfterHabitMove` rebuilds the whole order with stack members kept contiguous). If the
  // move empties the habit's former stack, that now-memberless shell is deleted (unless the
  // caller asks to keep it — see `keepEmptyShell` on the context type).
  const runMoveHabit = useCallback(
    async (
      habitId: string,
      target: { toStackId: string | null; placement?: MovePlacement; keepEmptyShell?: boolean },
    ) => {
      if (!userId) return false;
      const prevHabits = habitsRef.current;
      const prevStacks = stacksRef.current;
      const habit = prevHabits.find((h) => h.id === habitId);
      if (!habit || habit.id.startsWith('temp-')) return false;
      // An exchange is anchored to an urge, not to a moment, so it has no business in a stack:
      // inside one it would be swept up by that stack's seal and lose its own tick. No UI offers
      // the move, but the guard belongs here — this is the single mutation behind the drag, the
      // add-to-stack sheet and the member row's "Remove".
      if (isExchange(habit)) return false;
      const { toStackId } = target;
      if (toStackId && !prevStacks.some((s) => s.id === toStackId)) return false; // stale drop target
      // Same stack with no explicit placement = already where it's going; WITH a placement it's
      // a reorder within the stack (a legitimate move).
      if ((habit.stack_id ?? null) === toStackId && !target.placement) return false;
      // Names are unique only within a container (`siblingNames`): the same deed may stand in several
      // stacks, but never twice in one — and the loose habits are one container too. Every door into
      // a stack lands here (the picker, the drag's join, Discover, createHabitInStack, the Undos), so
      // this is where a move that would set a habit beside its namesake is refused: no write, no
      // optimistic change, and the toast says why. The picker and the drag check the same rule
      // first, so they never offer it; this is what keeps any other path from slipping one through.
      const clash = clashOnMove(prevHabits, habitId, toStackId);
      if (clash) {
        const toStack = toStackId ? prevStacks.find((s) => s.id === toStackId) : undefined;
        showToast(moveRefusal(toStack?.name ?? null, clash), 'danger');
        return false;
      }

      const fromStackId = habit.stack_id ?? null;
      let placement: MovePlacement =
        target.placement ??
        (toStackId
          ? { type: 'member-append' }
          : fromStackId
            ? { type: 'after-unit', key: `stack:${fromStackId}` } // "Remove" lands right after its old card
            : { type: 'before-unit', key: null });
      // A first member entering an empty anchored stack births the card's place in the list:
      // land the new unit at its day-order slot (the newcomer joins the day sequence; nothing
      // else moves, and any drag afterwards still wins). Only the blind "append" default is
      // upgraded — a geometric placement from the drag layer is never overridden.
      if (toStackId && placement.type === 'member-append' && !prevHabits.some((h) => h.stack_id === toStackId)) {
        const toStack = prevStacks.find((s) => s.id === toStackId);
        const slot = toStack ? dayOrderPlacement(prevHabits, prevStacks, momentOf(toStack)) : null;
        if (slot) placement = slot;
      }

      const { orderedIds } = orderAfterHabitMove(prevHabits, habitId, toStackId, placement);
      const byId = new Map(prevHabits.map((h) => [h.id, h]));
      const next = orderedIds
        .map((id, index) => {
          const h = byId.get(id);
          if (!h) return null;
          return { ...h, position: index, stack_id: id === habitId ? toStackId : h.stack_id };
        })
        .filter((h): h is Habit => h !== null);
      if (next.length !== prevHabits.length) return false; // unknown id crept in — bail rather than corrupt

      const emptyStackId =
        !target.keepEmptyShell && fromStackId && !next.some((h) => h.stack_id === fromStackId)
          ? fromStackId
          : null;

      mutationGen.current += 1;
      if (emptyStackId) deletedStackIds.current.add(emptyStackId);
      setHabits(next);
      // Synced immediately, for the reason spelled out in `reorderHabits`: a second move issued in
      // the same tick (the "Anchored N habits" Undo un-anchors each habit in a loop) must see this
      // one's positions, not the state from before the loop began.
      habitsRef.current = next;
      if (emptyStackId) setStacks((prev) => prev.filter((s) => s.id !== emptyStackId));

      // On failure, restore only the shell this move removed — a wholesale prevStacks
      // restore would clobber unrelated concurrent stack ops. The shell is still in the table in
      // both failure paths below, so its tombstone lifts with it.
      const restoreShell = () => {
        if (emptyStackId) deletedStackIds.current.delete(emptyStackId);
        const shell = prevStacks.find((s) => s.id === emptyStackId);
        if (shell) setStacks((cur) => (cur.some((s) => s.id === shell.id) ? cur : [...cur, shell]));
      };
      if (!(await persistGrouping(next, prevHabits))) {
        if (emptyStackId) restoreShell();
        setError('Could not move that habit. Check your connection.');
        return false;
      }
      if (emptyStackId) {
        const { error: delErr } = await supabase.from('habit_stacks').delete().eq('id', emptyStackId);
        // The move itself stands; a failed shell delete just leaves the empty stack in place
        // (it still exists in the DB) — the next emptying move will retry the cleanup.
        if (delErr) restoreShell();
      }
      return true;
    },
    [userId, persistGrouping, showToast, habitsRef, stacksRef],
  );
  const moveHabit = useGuardedMutation(beginMutation, endMutation, runMoveHabit);

  // Moving the last act deletes its old stack. Capture the name and moment
  // before moving, and wait for deletion to settle before offering Undo.
  const moveToStackWithUndo = useCallback(async (habitId: string, stackId: string, created = false) => {
    const before = habitsRef.current;
    const restore = placementToRestore(before, habitId);
    const destination = stacksRef.current.find((stack) => stack.id === stackId);
    if (!restore || !destination) return;
    const source = stacksRef.current.find((stack) => stack.id === restore.toStackId);
    if (!(await moveHabit(habitId, { toStackId: stackId }))) return;
    const undo = async () => {
      if (!habitsRef.current.some((h) => h.id === habitId && h.stack_id === stackId)) return;
      if (source && !stacksRef.current.some((stack) => stack.id === source.id)) {
        const restored = await createStack(source.name, [habitId], { moment: momentOf(source) });
        if (restored && created && !habitsRef.current.some((h) => h.stack_id === stackId)) {
          await deleteStack(stackId);
        }
      } else {
        await moveHabit(habitId, { ...restore, keepEmptyShell: !created });
      }
    };
    if (!created) haptics.added();
    const message = created ? `Created ${destination.name}, with the act in it` : `Moved to ${destination.name}`;
    showToast(message, 'success', { label: 'Undo', onPress: () => void undo() });
  }, [createStack, deleteStack, habitsRef, stacksRef, moveHabit, showToast]);

  // Create-into-a-stack is the two proven mutations chained (not a stack_id on the insert):
  // `createHabits` syncs `habitsRef` on resolve, so the follow-up move sees the fresh row, and
  // `moveHabit` keeps the position space contiguous. The one-frame standalone hop sits behind
  // the Add modal, so it is never visible on Today.
  const createHabitInStack = useCallback(
    async (input: HabitCreate, stackId: string, opts?: { source?: HabitsAddedSource }) => {
      const [habit] = await createHabits([input], opts);
      if (!habit) return false; // createHabits already surfaced the error
      if (!stacksRef.current.some((s) => s.id === stackId)) return true; // stack gone — habit stays standalone
      await moveHabit(habit.id, { toStackId: stackId, placement: { type: 'member-append' } });
      return true;
    },
    [createHabits, moveHabit, stacksRef],
  );

  const dismissError = useCallback(() => setError(null), []);

  // `habit_count` rides every event once the habits are in — not from the first commit, which can
  // be an empty list waiting on its fetch and would file everyone under the empty state.
  useEffect(() => {
    if (!loading) void analytics.register({ habit_count: habitCountBucket(habits.length) });
  }, [loading, habits.length]);

  // Tasks need the viewed day reactively, but habit completion state only at the instant a task
  // is ticked. A stable getter keeps ordinary habit mutations out of TasksProvider's render path
  // while preserving the freshest possible day-close inputs at that event seam.
  const getDayCloseSnapshot = useCallback<() => HabitsDayCloseSnapshot>(
    () => ({
      habits: unresolved.current ? [] : habitsRef.current,
      completed: completedRef.current,
      skipped: skippedRef.current,
    }),
    [completedRef, habitsRef, skippedRef, unresolved],
  );

  const value = useMemo<HabitsContextValue>(() => {
    const min = addDaysISO(today, -BACKFILL_DAYS);
    return {
      habits,
      stacks,
      completed,
      skipped,
      counts,
      loading,
      completionsLoading,
      dayReadFailed,
      structureUnavailable,
      retryCompletions: fetchCompletions,
      clearCompletionHistory,
      error,
      today,
      viewDate,
      minViewDate: min,
      isToday,
      remainingToday,
      dismissError,
      refresh,
      reload,
      setViewDate,
      createHabits,
      toggleAct: toggleHabit,
      toggleLoose: toggleHabit,
      takeOneBack,
      skipHabit,
      updateHabit,
      deleteHabit,
      reorderHabits,
      createStack,
      updateStack,
      deleteStack,
      moveHabit,
      moveToStackWithUndo,
      createHabitInStack,
    };
  }, [
    habits,
    stacks,
    completed,
    skipped,
    counts,
    loading,
    completionsLoading,
    dayReadFailed,
    structureUnavailable,
    fetchCompletions,
    clearCompletionHistory,
    error,
    today,
    viewDate,
    isToday,
    remainingToday,
    dismissError,
    refresh,
    reload,
    setViewDate,
    createHabits,
    toggleHabit,
    takeOneBack,
    skipHabit,
    updateHabit,
    deleteHabit,
    reorderHabits,
    createStack,
    updateStack,
    deleteStack,
    moveHabit,
    moveToStackWithUndo,
    createHabitInStack,
  ]);

  const taskBridgeValue = useMemo<HabitsTaskBridgeContextValue>(
    () => ({ viewDate, today, getDayCloseSnapshot }),
    [viewDate, today, getDayCloseSnapshot],
  );
  const summaryValue = useMemo<HabitsSummaryContextValue>(
    () => ({ remainingToday, hasHabits: habits.length > 0 }),
    [remainingToday, habits.length],
  );

  return (
    <HabitsTaskBridgeContext value={taskBridgeValue}>
      <HabitsSummaryContext value={summaryValue}>
        <HabitsContext value={value}>{children}</HabitsContext>
      </HabitsSummaryContext>
    </HabitsTaskBridgeContext>
  );
}

export function useHabits() {
  const ctx = useContext(HabitsContext);
  if (!ctx) throw new Error('useHabits must be used within a HabitsProvider');
  return ctx;
}

/** Narrow bridge for TasksProvider: changes on day navigation, never on an in-day habit action. */
export function useHabitsTaskBridge(): HabitsTaskBridgeContextValue {
  const ctx = useContext(HabitsTaskBridgeContext);
  if (!ctx) throw new Error('useHabitsTaskBridge must be used within a HabitsProvider');
  return ctx;
}

/** Minimal live summary for badge/read-status leaves. */
export function useHabitsSummary(): HabitsSummaryContextValue {
  const ctx = useContext(HabitsSummaryContext);
  if (!ctx) throw new Error('useHabitsSummary must be used within a HabitsProvider');
  return ctx;
}
