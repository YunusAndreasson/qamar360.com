import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useHabits } from '@/hooks/use-habits';
import { fetchCompletionRows } from '@/lib/completion-reads';
import { weekStartISO } from '@/lib/dates';
import { buildDayRecord, rateOf, replaceDay, rowsForDay } from '@/lib/day-record';
import { usePreference } from '@/lib/preferences';
import type { CompletionRow } from '@/lib/progress';

type DayRecord = {
  /** The window includes the full current Hijri month, including local edits. */
  byDay: ReadonlyMap<string, CompletionRow[]> | undefined;
  /**
   * A day's completion, 0–1; `null` when the day asked for nothing; `undefined` when the record
   * has no word on it here (a day still ahead, one before the window, or before the first read).
   */
  rateOn: (iso: string) => number | null | undefined;
  /** Re-read the window: Today's focus and pull-to-refresh, beside the day's own refresh. */
  refresh: () => Promise<void>;
};

const ResetProgressContext = createContext<(() => Promise<void>) | null>(null);
const DayRecordContext = createContext<DayRecord | null>(null);

/**
 * Every day you can reach from Today, with how much of each was kept: the week bar's orbits.
 *
 * The window is the days that can be backfilled, widened back to the Saturday that opens their
 * first week, so the earliest week in the bar is whole. One read of it, then kept current from the
 * day itself: whatever the viewed day's list shows (a tick still on its way to the server
 * included) is written into the record as it changes, so the orbit above a day moves with the
 * day's own ring, and is still right after you leave it. Nothing else writes completions for a past
 * day, and a change from outside (resetting progress in Settings) comes back with Today's focus
 * refresh.
 *
 * Its own provider rather than more of `HabitsProvider`: that one owns the day and its writes, this
 * only reads them, and the two are wired by nothing but the viewed day's sets.
 */
export function DayRecordProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { habits, completed, skipped, counts, completionsLoading, viewDate, today, minViewDate, clearCompletionHistory } = useHabits();
  const from = weekStartISO(minViewDate);
  const hijriOffset = usePreference('hijriOffset');
  const calendar = useMemo(() => ({ habits, from, today, hijriOffset }), [habits, from, today, hijriOffset]);
  // Reads publish raw rows. Build against the calendar and local ticks current at render time,
  // even when a write, a day switch or a schedule edit happened while the read was in flight.
  const [record, setRecord] = useState<ReturnType<typeof buildDayRecord> | CompletionRow[] | null>(null);
  const [written, setWritten] = useState({ viewDate, completed, skipped, counts });

  // Only the newest read may land. The window moves at midnight (and the account can change), and
  // a read for the old window that resolves after the new one's would put yesterday's record back
  // over today's: an orbit missing for the new day, or the old first week, until the next focus.
  const latestRead = useRef(0);
  const reset = useCallback(async () => {
    await clearCompletionHistory();
    latestRead.current += 1;
    setRecord([]);
  }, [clearCompletionHistory]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    const read = ++latestRead.current;
    let data: CompletionRow[];
    try {
      data = await fetchCompletionRows(userId, (q) => q.gte('completed_at', from).lte('completed_at', today));
    } catch {
      return; // keep what is drawn; the next focus tries again
    }
    if (read !== latestRead.current) return;
    setRecord(data);
  }, [userId, from, today]);

  // The first read, and again whenever the window moves (a new day, another account). The
  // `void (async …)()` shape, as the other providers use, for the compiler lint.
  useEffect(() => {
    void (async () => {
      await refresh();
    })();
  }, [refresh]);

  // Each settled change to the viewed day goes into the record as it renders, so the orbit above
  // the day moves in the same frame as the day's own rings, and leaving the day keeps it. Adjusted
  // during render rather than in an effect (React's pattern for state that follows other state):
  // an effect would paint the bar one frame behind the list on every tick.
  const unwritten =
    written.viewDate !== viewDate || written.completed !== completed || written.skipped !== skipped || written.counts !== counts;
  let current = Array.isArray(record) ? buildDayRecord(calendar, record) : record;
  // A schedule, calendar adjustment or window change can affect every day, even without a tick.
  if (current && (current.habits !== habits || current.from !== from || current.today !== today || current.hijriOffset !== hijriOffset)) {
    current = buildDayRecord(calendar, [...current.byDay.values()].flat());
  }
  // Never overlay the temporarily blank sets while a newly selected day is loading.
  if (!completionsLoading && (unwritten || Array.isArray(record))) {
    setWritten({ viewDate, completed, skipped, counts });
    if (current) current = replaceDay(current, viewDate, rowsForDay(viewDate, completed, skipped, counts));
  }
  if (current !== record) setRecord(current);
  const tallies = current?.tallies;
  const rateOn = (iso: string) => (tallies?.has(iso) ? rateOf(tallies.get(iso)) : undefined);

  return (
    <ResetProgressContext value={reset}>
      <DayRecordContext value={{ rateOn, refresh, byDay: current?.byDay }}>{children}</DayRecordContext>
    </ResetProgressContext>
  );
}

/** Settings only needs the action. Keep it independent of every check-in. */
export function useResetProgress() {
  const reset = useContext(ResetProgressContext);
  if (!reset) throw new Error('useResetProgress must be used within a DayRecordProvider');
  return reset;
}

export function useDayRecord(): DayRecord {
  const value = useContext(DayRecordContext);
  if (!value) throw new Error('useDayRecord must be used within a DayRecordProvider');
  return value;
}
