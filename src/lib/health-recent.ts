/**
 * The last week beside the month before it: what every answer on the Health tab is worked out from.
 * Pure.
 *
 * A week, because one night says little and one bad one should not change a word on the screen. The
 * month before it, because that is as far back as every reader can share: iOS 27 offers "past 30
 * days" as a choice of its own.
 *
 * Sleep is counted by the Islamic day, Maghrib to Maghrib, so a night broken for Fajr and a rest at
 * midday are one day's sleep and are added up as one. Everything a watch or phone totals from
 * midnight is counted by the civil day, or a count of steps would open on a fall at every Maghrib.
 */
import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import type { Place } from '@/lib/ephemeris';
import type { Alert, Person, Reading, Workout } from '@/lib/health';
import type { Span } from '@/lib/health-month';
import { islamicDay, type FajrAngle, type IslamicDay } from '@/lib/islamic-day';
import { lengthOf, merge, qaylulah, sleepIn, type SleepSample } from '@/lib/sleep';

const MINUTE_MS = 60_000;
const HALF_HOUR_MS = 30 * MINUTE_MS;

/** Buckets are counted off in hours, so past a clock change one opens an hour before or after midnight. */
const CLOCK_CHANGE_MS = 2 * 3_600_000;

/** Days in the week being judged. */
export const WEEK = 7;
/** Days before it that make up the reader's usual. */
export const BEFORE = 28;
/** Fewer days of a figure than this in the week, and nothing is said about it. */
export const ENOUGH_NOW = 4;
/** Fewer than this in the month before, and there is no usual to compare with yet. */
const ENOUGH_BEFORE = 14;

/** Everything read for the answers. Half-hours are counted from the first day's opening. */
export type RecentSamples = {
  sleep: readonly SleepSample[];
  /** Half-hours. */
  heartRate: readonly Reading[];
  /** Half-hours, as SDNN or as RMSSD: whichever this reader's device records, never the two together. */
  variability: readonly Reading[];
  /** Half-hours. */
  breathing: readonly Reading[];
  /** Civil days, as are the rest. */
  steps: readonly Reading[];
  distance: readonly Reading[];
  flights: readonly Reading[];
  /** Pushes of a wheelchair. */
  pushes: readonly Reading[];
  burned: readonly Reading[];
  /** Minutes, as {@link exerciseByDay} gives them. */
  exercise: readonly Reading[];
  /** Minutes of hard effort. */
  hard: readonly Reading[];
  workouts: readonly Workout[];
  daylight: readonly Reading[];
  eaten: readonly Reading[];
  resting: readonly Reading[];
  walkingHeart: readonly Reading[];
  recovery: readonly Reading[];
  walkingSpeed: readonly Reading[];
  /** mmHg, on the days it was measured. */
  systolic: readonly Reading[];
  diastolic: readonly Reading[];
  /** Kilograms, on the days it was measured. */
  weight: readonly Reading[];
  /** By the night it ended, whether Apple calls its breathing disturbances elevated. */
  disturbances: readonly { start: number; elevated: boolean }[];
  /** Oldest first, over the last three months. */
  steadiness: readonly { start: number; level: 'ok' | 'low' | 'veryLow' }[];
  /** Noon to noon, so a night falls in one of them. */
  wristTemperature: readonly Reading[];
  /** Over the last three months: the watch works it out only now and then. */
  vo2Max: readonly Reading[];
  alerts: readonly Alert[];
  person: Person;
};

export type RecentDay = IslamicDay & {
  /** Time asleep in the whole day, in ms, naps and all. 0 when nothing was recorded. */
  asleep: number;
  nap: number;
  deep: number;
  rem: number;
  /** Minutes from the noon before to falling asleep and to waking for good. */
  asleepAt: number | null;
  awakeAt: number | null;
  /** The lowest half-hour of the night, in bpm. */
  sleepingHeart: number | null;
  variability: number | null;
  breathing: number | null;
  wristTemperature: number | null;
};

/** The days the answers rest on, oldest first, ending with the one that holds `now`. */
export function recentDays(running: string, place: Place, angle: FajrAngle): IslamicDay[] {
  const count = WEEK + BEFORE + 1;
  return Array.from({ length: count }, (_, i) => islamicDay(addDaysISO(running, i - count + 1), place, angle));
}

/** Minutes in `spans` by the civil day each began, overlaps counted once. */
export function minutesByDay(spans: readonly Span[]): Reading[] {
  const days = new Map<string, number>();
  for (const { start, end } of merge(spans)) {
    const day = todayLocalISO(new Date(start));
    days.set(day, (days.get(day) ?? 0) + (end - start) / MINUTE_MS);
  }
  return [...days].map(([day, value]) => ({ start: localDate(day).getTime(), value }));
}

/**
 * Minutes of exercise a day. Only an Apple Watch counts them; a workout from any other watch or app
 * is a workout and nothing more. So each day has the larger of the two, and never both: a run the
 * watch counted is in its minutes already. Strength is a kind of its own, and a gentle workout isn't
 * brisk enough to count.
 */
export function exerciseByDay(counted: readonly Reading[], workouts: readonly Workout[]): Reading[] {
  const days = new Map(counted.map(({ start, value }) => [todayLocalISO(new Date(start + CLOCK_CHANGE_MS)), value]));
  for (const { start, value } of minutesByDay(workouts.filter(({ kind }) => kind === 'other'))) {
    const day = todayLocalISO(new Date(start));
    days.set(day, Math.max(days.get(day) ?? 0, value));
  }
  return [...days].map(([day, value]) => ({ start: localDate(day).getTime(), value })).sort((a, b) => a.start - b.start);
}

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/** Half-hour readings whose middle falls inside any of `spans`. */
function during(readings: readonly Reading[], spans: readonly Span[]): number[] {
  return readings
    .filter(({ start }) => spans.some((span) => start + HALF_HOUR_MS / 2 >= span.start && start + HALF_HOUR_MS / 2 < span.end))
    .map(({ value }) => value);
}

/** Up for less than this, it is still the same sleep. */
const SAME_SLEEP_MS = 60 * MINUTE_MS;

export function readRecent(days: readonly IslamicDay[], samples: RecentSamples): RecentDay[] {
  // A sleep that runs over Maghrib is one sleep, and belongs to the day it ends in: someone who works
  // nights in a northern winter, or goes to bed before sunset in its summer, sleeps right across it.
  const sleeps = merge(samples.sleep.filter(({ stage }) => stage !== 'awake' && stage !== 'inBed'), SAME_SLEEP_MS);
  const opening = (maghrib: number) => sleeps.find((span) => span.start < maghrib && span.end > maghrib)?.start ?? maghrib;
  return days.map((day) => {
    const { asleep, deep, rem } = sleepIn(samples.sleep, { start: opening(day.start), end: opening(day.end) });
    // The night is what began before sunrise; a rest later in the day has its own hours.
    const night = asleep.filter((span) => span.start < day.sunrise);
    const noon = localDate(addDaysISO(day.date, -1), 12).getTime();
    const heart = during(samples.heartRate, night);
    const variability = during(samples.variability, night);
    const breathing = during(samples.breathing, night);
    return {
      ...day,
      asleep: lengthOf(asleep),
      nap: lengthOf(qaylulah(day, asleep)),
      deep,
      rem,
      asleepAt: night.length ? (night[0]!.start - noon) / MINUTE_MS : null,
      awakeAt: night.length ? (night.at(-1)!.end - noon) / MINUTE_MS : null,
      sleepingHeart: heart.length ? Math.min(...heart) : null,
      variability: variability.length ? median(variability) : null,
      breathing: breathing.length ? mean(breathing) : null,
      wristTemperature: samples.wristTemperature.find(({ start }) => Math.abs(start - noon) < 2 * 3_600_000)?.value ?? null,
    };
  });
}

/** Days as they are drawn, oldest first. `null` where nothing was recorded. */
export type Drawn = { dates: readonly string[]; values: readonly (number | null)[]; judged: number };

export function average(values: readonly (number | null)[]): number | null {
  const told = values.filter((value) => value !== null);
  return told.length ? mean(told) : null;
}

/** Days added up into weeks, the last one ending on the last day. */
export function byWeek({ dates, values, judged }: Drawn): Drawn {
  const weeks = Math.floor(values.length / WEEK);
  const of = (week: number) => values.slice(values.length - (weeks - week) * WEEK, values.length - (weeks - week - 1) * WEEK);
  return {
    dates: Array.from({ length: weeks }, (_, week) => dates.at((week - weeks) * WEEK)!),
    values: Array.from({ length: weeks }, (_, week) => {
      const told = of(week).filter((value) => value !== null);
      return told.length ? told.reduce((sum, value) => sum + value, 0) : null;
    }),
    judged: Math.ceil(judged / WEEK),
  };
}

const HOUR_MS = 60 * MINUTE_MS;

/** The week being judged and the month it is set beside. A night still going on isn't a short one. */
export function heartDays(samples: RecentSamples, now: number): Drawn {
  const dates = civilDays(now, WEEK + BEFORE);
  return { dates, values: onDays(dates, samples.resting), judged: WEEK };
}

/** The same for sleep, in hours. */
export function sleepDays(days: readonly RecentDay[], now: number): Drawn {
  const nights = days.filter((day) => now >= day.sunrise).slice(-WEEK - BEFORE);
  return { dates: nights.map(({ date }) => date), values: nights.map(({ asleep }) => (asleep > 0 ? asleep / HOUR_MS : null)), judged: WEEK };
}

/** One figure: the week's own, and the reader's usual when there is one. */
export type Signal = { now: number; usual: { middle: number; low: number; high: number } | null };

/**
 * `week` beside `before`, both with the gaps left in.
 *
 * The usual is the middle of the month before, give or take how much this person's own days swing,
 * and never less than `least`: the smallest change the measurement can really tell.
 */
export function signal(week: readonly (number | null)[], before: readonly (number | null)[], least: number): Signal | null {
  const now = week.filter((value) => value !== null);
  if (now.length < ENOUGH_NOW) return null;
  const then = before.filter((value) => value !== null);
  if (then.length < ENOUGH_BEFORE) return { now: median(now), usual: null };
  const middle = median(then);
  const swing = 1.4826 * median(then.map((value) => Math.abs(value - middle)));
  const give = Math.max(least, swing);
  return { now: median(now), usual: { middle, low: middle - give, high: middle + give } };
}

/** `count` civil days, oldest first, ending `ago` days before the one holding `now`. */
export function civilDays(now: number, count: number, ago = 0): string[] {
  const today = todayLocalISO(new Date(now));
  return Array.from({ length: count }, (_, i) => addDaysISO(today, i - count + 1 - ago));
}

/** Civil-day readings laid on `dates`, with a gap where there is none. */
export function onDays(dates: readonly string[], readings: readonly Reading[]): (number | null)[] {
  const byDay = new Map(readings.map(({ start, value }) => [todayLocalISO(new Date(start + CLOCK_CHANGE_MS)), value]));
  return dates.map((date) => byDay.get(date) ?? null);
}
