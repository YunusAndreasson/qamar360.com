/**
 * Which of the user's own habits say something about their nights and their fasts.
 *
 * Read from the ticks, never the other way round: a sensor can be shown beside a deed, it can't be
 * the reason one is recorded.
 */
import { SUNNAH_PRESETS } from '@/constants/sunnah-habits';
import { normalizeName } from '@/lib/names';
import type { CompletionRow } from '@/lib/progress';
import type { Ticks } from '@/lib/sleep';

const DEEDS: Record<keyof Ticks, readonly string[]> = {
  tahajjud: ['tahajjud'],
  fajr: ['fajr-on-time', 'sunnah-before-fajr'],
  fasted: ['fast-mon-thu', 'fast-white-days', 'fast-arafah', 'fast-ashura', 'fast-ramadan'],
};

const presetNames = new Map(SUNNAH_PRESETS.map((preset) => [normalizeName(preset.name), preset.id]));

type Named = { id: string; name: string; preset_id?: string | null };

/** Habit id → the deed it stands for, for the habits that stand for one. A habit added before
 *  presets were recorded on it is known by carrying the preset's own name. */
export function deedHabits(habits: readonly Named[]): Map<string, keyof Ticks> {
  const out = new Map<string, keyof Ticks>();
  for (const habit of habits) {
    const preset = habit.preset_id ?? presetNames.get(normalizeName(habit.name));
    if (!preset) continue;
    for (const deed of Object.keys(DEEDS) as (keyof Ticks)[]) if (DEEDS[deed].includes(preset)) out.set(habit.id, deed);
  }
  return out;
}

export const NO_TICKS: Ticks = { tahajjud: false, fajr: false, fasted: false };

/** Day → what was ticked on it. */
export function ticksByDay(rows: Iterable<CompletionRow>, deeds: ReadonlyMap<string, keyof Ticks>): Map<string, Ticks> {
  const out = new Map<string, Ticks>();
  for (const row of rows) {
    const deed = deeds.get(row.habit_id);
    if (!deed || row.status !== 'done') continue;
    out.set(row.completed_at, { ...(out.get(row.completed_at) ?? NO_TICKS), [deed]: true });
  }
  return out;
}
