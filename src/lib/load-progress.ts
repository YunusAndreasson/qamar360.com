/**
 * Reading the record: one fetch, and the pure sweep run over it.
 *
 * This is the data layer under {@link import('@/hooks/use-progress').useProgress}, and it lives
 * apart from that hook because two callers need it from **outside** the navigator — the
 * day-complete overlay and the lunar-update arming. A provider-free loader was never a hook's to
 * own; it is here, where `lib/notifications` and `lib/preferences` already sit.
 */

import type { Habit } from '@/hooks/use-habits';
import { fetchCompletionRows } from '@/lib/completion-reads';
import { addDaysISO } from '@/lib/dates';
import { computeMonthSummary, withDoneToday, type CompletionRow, type MonthSummary } from '@/lib/progress';
import { supabase } from '@/lib/supabase';

// Two Hijri months of at most 30 days cover the comparison. The Progress tab still reads all time.
const COMPARISON_DAYS = 60;

/** Pull habits + completions for a user, optionally limited to the last `windowDays`. Shared by
 *  the focus-driven hook (all time) and the one-shot {@link loadProgress} (windowed — the
 *  day-complete celebration fetches outside the navigator, where `useFocusEffect` can't run).
 *  Throws on a query error. */
export async function fetchProgressWindow(
  userId: string,
  today: string,
  windowDays?: number,
): Promise<{ habits: Habit[]; completions: CompletionRow[] }> {
  const [habitsRes, completions] = await Promise.all([
    supabase.from('habits').select('*').eq('user_id', userId).order('position', { ascending: true }),
    fetchCompletionRows(userId, (query) =>
      windowDays === undefined ? query : query.gte('completed_at', addDaysISO(today, 1 - windowDays)).lte('completed_at', today),
    ),
  ]);
  if (habitsRes.error) throw habitsRes.error;
  return { habits: (habitsRes.data ?? []) as Habit[], completions };
}

/** Only this month vs last for celebrations and lunar reminders. Include local ticks still in flight. */
export async function loadProgress(userId: string, today: string, doneToday: string[]): Promise<{ month: MonthSummary | null }> {
  const { habits, completions } = await fetchProgressWindow(userId, today, COMPARISON_DAYS);
  return { month: computeMonthSummary(habits, withDoneToday(completions, doneToday, today), today) };
}
