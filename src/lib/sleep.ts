/**
 * Sleep as it was recorded, made into the nights the Health tab draws. Pure.
 *
 * Three rules, each there because the plain reading is wrong:
 *
 * - **One source a day.** A watch, a phone and a sleep app all write the same night. Added up they
 *   make eleven hours of it, so each day is read from whichever of them recorded the most.
 * - **In bed is not asleep.** A phone on its own often records only that; it is left out rather than
 *   passed off as sleep.
 * - **A wake is only a prayer's if a person said so.** Being up at three says nothing about why. A
 *   wake is marked when a habit ticked for that day accounts for it, and never otherwise.
 */
import { clip, type Span } from '@/lib/health-month';
import type { IslamicDay } from '@/lib/islamic-day';

const MINUTE_MS = 60_000;
/** A wake shorter than this is turning over. It is not drawn, and it is not called a wake. */
export const STIR_MS = 10 * MINUTE_MS;
/** Up for longer than this between two sleeps is a day begun, not a night broken. */
const LONGEST_WAKE_MS = 3 * 60 * MINUTE_MS;
/** How long before Fajr a wake can begin and still be suḥūr. */
const SUHUR_MS = 90 * MINUTE_MS;

export type SleepSample = {
  start: number;
  end: number;
  /** `asleep` is light sleep too, and all of it from a source that doesn't tell the stages apart. */
  stage: 'asleep' | 'deep' | 'rem' | 'awake' | 'inBed';
  /** The app or device that wrote it. */
  source: string;
};

/** What the user ticked on a day that can account for being up in its night. */
export type Ticks = { tahajjud: boolean; fajr: boolean; fasted: boolean };

/** Spans in order, joined where they touch or stand closer than `gap`. */
export function merge(spans: readonly Span[], gap = 0): Span[] {
  const out: Span[] = [];
  for (const span of [...spans].sort((a, b) => a.start - b.start)) {
    const last = out.at(-1);
    if (last && span.start - last.end <= gap) last.end = Math.max(last.end, span.end);
    else out.push({ ...span });
  }
  return out;
}

export const lengthOf = (spans: readonly Span[]) => spans.reduce((sum, span) => sum + span.end - span.start, 0);

/** Time asleep inside `day`, to the minute it was recorded, from its fullest single source, with
 *  that source's own word on how much of it was deep or dreaming sleep. */
export function sleepIn(samples: readonly SleepSample[], day: Span): { asleep: Span[]; deep: number; rem: number } {
  const bySource = new Map<string, SleepSample[]>();
  for (const sample of samples) {
    if (sample.stage === 'awake' || sample.stage === 'inBed') continue;
    const span = clip(sample, day);
    if (!span) continue;
    const held = bySource.get(sample.source);
    if (held) held.push({ ...sample, ...span });
    else bySource.set(sample.source, [{ ...sample, ...span }]);
  }
  let fullest: { asleep: Span[]; deep: number; rem: number } = { asleep: [], deep: 0, rem: 0 };
  for (const spans of bySource.values()) {
    const asleep = merge(spans.map(({ start, end }) => ({ start, end })));
    if (lengthOf(asleep) <= lengthOf(fullest.asleep)) continue;
    const stage = (name: 'deep' | 'rem') => lengthOf(merge(spans.filter((span) => span.stage === name).map(({ start, end }) => ({ start, end }))));
    fullest = { asleep, deep: stage('deep'), rem: stage('rem') };
  }
  return fullest;
}

const overlap = (a: Span, b: Span) => Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));

/** The wakes between `sleep`'s spans that the day's own ticks account for, in order. */
export function keptWakes(day: IslamicDay, sleep: readonly Span[], ticks: Ticks): Span[] {
  const wakes = sleep
    .slice(1)
    .map((span, i) => ({ start: sleep[i]!.end, end: span.start }))
    .filter((wake) => wake.end - wake.start >= STIR_MS && wake.end - wake.start <= LONGEST_WAKE_MS);
  // One wake for each deed: the one that shares the most time with when that deed is done. The rest
  // of a broken night stays what it is.
  const claim = (window: Span) => {
    const best = wakes.reduce<Span | null>(
      (most, wake) => (overlap(wake, window) > (most ? overlap(most, window) : 0) ? wake : most),
      null,
    );
    return best;
  };
  const kept = new Set<Span | null>();
  if (ticks.tahajjud) kept.add(claim({ start: day.lastThird, end: day.fajr }) ?? claim({ start: day.start, end: day.fajr }));
  if (ticks.fajr) kept.add(claim({ start: day.fajr, end: day.sunrise }));
  if (ticks.fasted) kept.add(claim({ start: day.fajr - SUHUR_MS, end: day.fajr }));
  return wakes.filter((wake) => kept.has(wake));
}

const NAP_EARLIEST_MS = 60 * MINUTE_MS;
const NAP_LATEST_MS = 3 * 60 * MINUTE_MS;

/** The part of a day's sleep that was a qaylūlah: a rest begun around midday, not a long sleep in. */
export function qaylulah(day: IslamicDay, asleep: readonly Span[]): Span[] {
  return merge(asleep, STIR_MS).filter(
    (span) =>
      span.start >= day.midday - NAP_EARLIEST_MS &&
      span.start <= day.midday + NAP_LATEST_MS &&
      span.end - span.start <= NAP_LATEST_MS,
  );
}
