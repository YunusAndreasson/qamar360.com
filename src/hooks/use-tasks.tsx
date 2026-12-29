import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useDayComplete } from '@/components/day-complete';
import { useAuth } from '@/hooks/use-auth';
import { useDayRead } from '@/hooks/use-day-read';
import { useGuardedMutation } from '@/hooks/use-guarded-mutation';
import { useHabitsTaskBridge } from '@/hooks/use-habits';
import { useLatestRef } from '@/hooks/use-latest-ref';
import { todayLocalISO } from '@/lib/dates';
import { dayCloseAfter, moonLitFor, setOpenTasksProbe } from '@/lib/day-close';
import { haptics } from '@/lib/haptics';
import { newId } from '@/lib/id';
import { createRefreshGuard } from '@/lib/refresh-guard';
import { DUPLICATE_ROW, supabase } from '@/lib/supabase';
import { openCountOn, visibleTasks, type Task } from '@/lib/tasks';
import { readTasksSnapshot, writeTasksSnapshot } from '@/lib/tasks-cache';

/**
 * The day's one-off tasks — the third thing a day contains, beside the stacks you keep and the
 * exchanges you hold.
 *
 * Its own provider, and its own table, because a task earns no degrees: see `lib/tasks.ts` for why
 * folding one into `habits` would rewrite the rates of months already closed. Everything here is
 * modelled on the completion paths in {@link import('./use-habits').HabitsProvider} — optimistic
 * write, one in-flight mutation per row, and a rollback that only fires if the viewed day hasn't
 * moved on underneath it.
 *
 * Mounted *inside* `HabitsProvider`, which owns the day (`viewDate`, `today`, the midnight
 * rollover) and the habits state this needs to know whether a tick just closed the day. The one
 * thing flowing the other way — "are there tasks still open?" — goes through the probe in
 * `lib/day-close.ts`, because a parent can't read its child's context.
 */

const SAVE_ERROR = 'Could not save that. Check your connection.';

/** Trailing delay before persisting the cold-start snapshot — the habits provider's rationale. */
const SNAPSHOT_DEBOUNCE_MS = 400;

type TasksContextValue = {
  /** The tasks to show on the viewed day, open ones first (see `lib/tasks.visibleTasks`). */
  tasks: Task[];
  /** How many are still open on the *real* today — the app icon badge's share of the day. */
  openToday: number;
  /** True while the selected day has no confirmed data. */
  loading: boolean;
  dayReadFailed: boolean;
  /** Plain-language message for the last failure, or null. */
  error: string | null;
  dismissError: () => void;
  /**
   * Write a new task on the viewed day. Blank titles are ignored; the answer says whether it was
   * persisted, so a caller that navigates away can wait for the row rather than racing its own
   * refetch.
   */
  createTask: (title: string) => Promise<boolean>;
  /** Tick it, or put it back on the list. */
  toggleTask: (taskId: string) => Promise<void>;
  /** Rewrite a task's title (the long-press edit). */
  renameTask: (taskId: string, title: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  /** Re-pull the viewed day (the day's pull-to-refresh rides along with the habits one). */
  refresh: () => Promise<boolean>;
};

const TasksContext = createContext<TasksContextValue | null>(null);
const TasksSummaryContext = createContext<{ openToday: number } | null>(null);

export function useTasks(): TasksContextValue {
  const value = useContext(TasksContext);
  if (!value) throw new Error('useTasks must be used within a TasksProvider');
  return value;
}

/** The one task value the app icon's badge needs, without subscribing it to the task collection. */
export function useTasksSummary(): { openToday: number } {
  const value = useContext(TasksSummaryContext);
  if (!value) throw new Error('useTasksSummary must be used within a TasksProvider');
  return value;
}

export function TasksProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { viewDate, today, getDayCloseSnapshot } = useHabitsTaskBridge();
  const { celebrate: showDayComplete } = useDayComplete();

  // Seed from the last-known snapshot so the section paints on the first frame instead of shoving
  // the day down a beat later. An earlier day's still holds the open to-dos (`visibleTasks` leaves
  // out what was finished then), but only today's counts as read, so ticking waits for the fetch.
  const [snapshot] = useState(readTasksSnapshot);
  const seed = snapshot && snapshot.userId === userId ? snapshot : null;

  const [rows, setRows] = useState<Task[]>(() => seed?.tasks ?? []);
  const [error, setError] = useState<string | null>(null);

  // Refs mirror state so async handlers and the day-close probe read the latest values.
  const rowsRef = useLatestRef(rows);
  const [writing, setWriting] = useState(false);
  const [refreshGuard] = useState(() => createRefreshGuard(setWriting));
  const viewDateRef = useLatestRef(viewDate);
  const todayRef = useLatestRef(today);
  const pending = useRef<Set<string>>(new Set()); // task ids with an in-flight write
  const creating = useRef(new Set<string>());
  const renaming = useRef(new Set<string>());
  // Rows this session has deleted. A delete removes the row optimistically, its sheet pops on that
  // state, Today regains focus and refreshes — and that SELECT can reach the server before the
  // DELETE does, handing the to-do straight back. Filtering the fetch is what makes the delete
  // stick whichever round-trip wins; the id is dropped again only if the delete itself fails.
  const deletedIds = useRef<Set<string>>(new Set());

  /**
   * Fetch the rows the viewed day could need: everything ticked *that* day, plus every open task
   * there is. Open tasks are few (they leave the list the moment they're done) and the visibility
   * rule that decides which of them belong on this day is pure and tested — so the client keeps
   * one source of truth instead of the query re-stating it in PostgREST syntax.
   */
  const loadTasks = useCallback((owner: string, day: string, signal: AbortSignal) =>
    supabase.from('tasks')
      .select('*')
      .eq('user_id', owner)
      .or(`done_on.eq.${day},done_on.is.null`)
      .order('position', { ascending: true })
      .abortSignal(signal), []);
  const commitTasks = useCallback((data: Task[]) => {
    setRows(data.filter((t) => !deletedIds.current.has(t.id)));
  }, []);
  const { ready, failed: dayReadFailed, refresh } = useDayRead(
    userId, viewDate, seed?.day === todayLocalISO(), refreshGuard, loadTasks, commitTasks,
  );
  const loading = !ready;
  const unresolved = useLatestRef(loading);

  useEffect(() => {
    void refresh();
  }, [refresh, viewDate]);

  // Publish "how many tasks are open on this day" for the day-close rule in `lib/day-close.ts`.
  // Registered once and reading refs, so it always answers from current state without re-arming.
  useEffect(
    () => setOpenTasksProbe((day) => unresolved.current ? Infinity : openCountOn(rowsRef.current, day, todayRef.current)),
    [rowsRef, todayRef, unresolved],
  );

  // Persist the day's rows for the next cold start (trailing, so a burst of ticks writes once).
  useEffect(() => {
    if (loading || writing || !userId || error || dayReadFailed || viewDate !== today) return;
    const timer = setTimeout(() => {
      if (refreshGuard.idle()) writeTasksSnapshot({ userId, day: viewDate, tasks: rows });
    }, SNAPSHOT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [loading, writing, refreshGuard, userId, error, dayReadFailed, viewDate, today, rows]);

  const tasks = useMemo(() => visibleTasks(rows, viewDate, today), [rows, viewDate, today]);
  const openToday = useMemo(() => openCountOn(rows, today, today), [rows, today]);

  const dismissError = useCallback(() => setError(null), []);

  // One writer per title. Edits during an insert or earlier rename update the
  // row immediately. The writer picks up the newest title after each response.
  const saveTitle = useCallback(async (id: string, saved: string) => {
    renaming.current.add(id);
    try {
      while (true) {
        const wanted = rowsRef.current.find((row) => row.id === id)?.title;
        if (wanted === undefined || wanted === saved) break;
        try {
          const { error: failure } = await supabase.from('tasks').update({ title: wanted }).eq('id', id);
          if (failure) throw failure;
          saved = wanted;
        } catch {
          if (rowsRef.current.find((row) => row.id === id)?.title !== wanted) continue;
          const restored = rowsRef.current.map((row) => row.id === id ? { ...row, title: saved } : row);
          rowsRef.current = restored;
          setRows(restored);
          setError(SAVE_ERROR);
          break;
        }
      }
    } finally {
      renaming.current.delete(id);
    }
  }, [rowsRef]);

  const runCreateTask = useCallback(
    async (title: string) => {
      if (!userId) return false;
      const clean = title.trim();
      if (!clean) return false;

      const day = viewDateRef.current;
      const position = rowsRef.current.reduce((max, t) => Math.max(max, t.position), -1) + 1;
      // Keep the row mounted (and its editor focused) through the insert.
      const id = newId();
      creating.current.add(id);
      const optimistic: Task = {
        id,
        user_id: userId,
        title: clean,
        due_on: day,
        done_on: null,
        position,
        created_at: null,
        updated_at: null,
      };
      setRows((prev) => [...prev, optimistic]);
      rowsRef.current = [...rowsRef.current, optimistic];

      try {
        const { error: insError } = await supabase
          .from('tasks')
          .insert({ id, user_id: userId, title: clean, due_on: day, position });
        if (insError && insError.code !== DUPLICATE_ROW) throw insError;
      } catch {
        // Only the answer may have been lost. The text goes back in the field, so take down a row
        // that did land rather than show the to-do twice.
        deletedIds.current.add(id);
        void supabase.from('tasks').delete().eq('id', id).then(() => {});
        setRows((prev) => prev.filter((t) => t.id !== id));
        rowsRef.current = rowsRef.current.filter((t) => t.id !== id);
        setError('Could not add that. Check your connection.');
        return false;
      } finally {
        creating.current.delete(id);
      }
      if (deletedIds.current.has(id)) {
        const { error: deleteError } = await supabase.from('tasks').delete().eq('id', id);
        if (deleteError) {
          deletedIds.current.delete(id);
          setError('Could not delete that. Pull down to refresh.');
          return false;
        }
      } else {
        await saveTitle(id, clean);
      }
      return true;
    },
    [userId, rowsRef, viewDateRef, saveTitle],
  );

  /**
   * Tick a task for the viewed day, or put it back.
   *
   * What it records is a *day*, not a flag, so a task ticked while browsing last Tuesday is
   * recorded against Tuesday. The day's close is re-read here on the same seam the stack seal
   * uses: ticking the last open thing raises the celebration, and — because an open task holds
   * the day back — sealing every stack while one is still on the list deliberately does not.
   */
  const runToggleTask = useCallback(
    async (taskId: string) => {
      if (!userId || unresolved.current) return;
      if (creating.current.has(taskId)) return; // its insert is still in flight
      if (pending.current.has(taskId)) return; // ignore double-taps
      const current = rowsRef.current.find((t) => t.id === taskId);
      if (!current) return;

      const day = viewDateRef.current;
      const wasDone = current.done_on !== null;
      const nextDoneOn = wasDone ? null : day;
      pending.current.add(taskId);

      const applied = rowsRef.current.map((t) => (t.id === taskId ? { ...t, done_on: nextDoneOn } : t));
      setRows(applied);
      rowsRef.current = applied;

      if (wasDone) {
        haptics.uncompleted();
      } else {
        // One crisp confirm — never the seal's rounder tail beat, which means "a group settled
        // together". A task is one thing, standing on its own, exactly like an exchange.
        const habits = getDayCloseSnapshot();
        const close = dayCloseAfter(
          habits.habits,
          habits.skipped,
          habits.completed,
          new Set<string>(),
          day,
          openCountOn(applied, day, todayRef.current),
        );
        if (close.dayComplete) {
          haptics.celebrate(moonLitFor(day));
          if (day === todayRef.current) showDayComplete(day, close.doneIds);
        } else {
          haptics.completed();
        }
      }

      try {
        const { error: updError } = await supabase.from('tasks').update({ done_on: nextDoneOn }).eq('id', taskId);
        if (updError) throw updError;
      } catch {
        // The day may have changed mid-flight; only roll back if we're still on it.
        if (viewDateRef.current === day) {
          setRows((prev) => prev.map((t) => (t.id === taskId ? { ...t, done_on: current.done_on } : t)));
          rowsRef.current = rowsRef.current.map((t) => (t.id === taskId ? { ...t, done_on: current.done_on } : t));
        }
        setError(SAVE_ERROR);
      } finally {
        pending.current.delete(taskId);
      }
    },
    [userId, unresolved, showDayComplete, getDayCloseSnapshot, rowsRef, viewDateRef, todayRef],
  );

  const runRenameTask = useCallback(async (taskId: string, title: string) => {
    const clean = title.trim();
    const previous = rowsRef.current.find((t) => t.id === taskId);
    if (!clean || !previous || previous.title === clean) return;

    const applied = rowsRef.current.map((t) => (t.id === taskId ? { ...t, title: clean } : t));
    setRows(applied);
    rowsRef.current = applied;

    if (!creating.current.has(taskId) && !renaming.current.has(taskId)) {
      await saveTitle(taskId, previous.title);
    }
  }, [rowsRef, saveTitle]);

  const runDeleteTask = useCallback(async (taskId: string) => {
    const removed = rowsRef.current.find((t) => t.id === taskId);
    if (!removed) return;
    deletedIds.current.add(taskId);
    setRows((prev) => prev.filter((t) => t.id !== taskId));
    rowsRef.current = rowsRef.current.filter((t) => t.id !== taskId);
    haptics.removed();

    if (creating.current.has(taskId)) return; // the insert will finish the deletion

    const { error: delError } = await supabase.from('tasks').delete().eq('id', taskId);
    if (delError) {
      deletedIds.current.delete(taskId);
      setRows((prev) => [...prev, removed].sort((a, b) => a.position - b.position));
      rowsRef.current = [...rowsRef.current, removed].sort((a, b) => a.position - b.position);
      setError('Could not delete that. Check your connection.');
    }
  }, [rowsRef]);

  const createTask = useGuardedMutation(refreshGuard.begin, refreshGuard.end, runCreateTask);
  const toggleTask = useGuardedMutation(refreshGuard.begin, refreshGuard.end, runToggleTask);
  const renameTask = useGuardedMutation(refreshGuard.begin, refreshGuard.end, runRenameTask);
  const deleteTask = useGuardedMutation(refreshGuard.begin, refreshGuard.end, runDeleteTask);

  const value = useMemo(
    () => ({
      tasks,
      openToday,
      loading,
      dayReadFailed,
      error,
      dismissError,
      createTask,
      toggleTask,
      renameTask,
      deleteTask,
      refresh,
    }),
    [
      tasks,
      openToday,
      loading,
      dayReadFailed,
      error,
      dismissError,
      createTask,
      toggleTask,
      renameTask,
      deleteTask,
      refresh,
    ],
  );
  const summaryValue = useMemo(() => ({ openToday }), [openToday]);

  return (
    <TasksSummaryContext value={summaryValue}>
      <TasksContext value={value}>{children}</TasksContext>
    </TasksSummaryContext>
  );
}
