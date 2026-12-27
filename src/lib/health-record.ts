/**
 * From recorded samples to the figures and days the Health tab shows. Pure.
 *
 * Averages are over the days that have something to average: a night the watch was on the charger is
 * a night not recorded, not a night of no sleep. The running day is left out of a month's steps
 * until it has closed, or every morning would open on a fall.
 */
import { addDaysISO, DATE_LOCALE, hijriMonthRange, hijriParts, localDate, todayLocalISO } from '@/lib/dates';
import type { Place } from '@/lib/ephemeris';
import type { Reading } from '@/lib/health';
import { STEP_SLOT_MS, type HealthDay, type Span } from '@/lib/health-month';
import { NO_TICKS } from '@/lib/health-ticks';
import { islamicDay, type FajrAngle, type IslamicDay } from '@/lib/islamic-day';
import { asleepIn, keptWakes, lengthOf, merge, qaylulah, STIR_MS, type SleepSample, type Ticks } from '@/lib/sleep';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const RAMADAN = 9;

/** The raw reads behind one month, as they came from the health store. */
export type MonthSamples = {
  sleep: readonly SleepSample[];
  /** Quarter-hours. */
  steps: readonly Reading[];
  distance: readonly Reading[];
  burned: readonly Reading[];
  eaten: readonly Reading[];
};

export type RecordedDay = HealthDay & {
  /** Time asleep as recorded, in ms, with the short stirrings `sleep` closes over left out. */
  asleep: number;
  /** The part of it that was a rest at midday. */
  nap: number;
  walked: number;
  /** Steps from Fajr to midday. */
  morning: number;
};

export type MonthDays = {
  start: string;
  name: string;
  /** False only on a phone with no Hijri calendar, where the month is the civil one: its days are
   *  still Maghrib to Maghrib, but their numbers aren't the moon's. */
  hijri: boolean;
  days: IslamicDay[];
};

/** The month holding `iso`: the Hijri one, or the civil one where the phone has no other. */
function monthRange(iso: string) {
  const hijri = hijriMonthRange(iso);
  if (hijri) return { ...hijri, hijri: true, month: hijriParts(hijri.start)!.month };
  const date = localDate(iso);
  const start = addDaysISO(iso, 1 - date.getDate());
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const monthName = date.toLocaleDateString(DATE_LOCALE, { month: 'long' });
  return { start, end: addDaysISO(start, length - 1), length, monthName, hijri: false, month: date.getMonth() + 1 };
}

/** The month holding `iso`, as Islamic days over `place`. */
export function monthDays(iso: string, place: Place, angle: FajrAngle): MonthDays {
  const range = monthRange(iso);
  const days = Array.from({ length: range.length }, (_, i) => islamicDay(addDaysISO(range.start, i), place, angle));
  return { start: range.start, name: range.monthName, hijri: range.hijri, days };
}

export function recordDays(
  days: readonly IslamicDay[],
  samples: MonthSamples | undefined,
  ticks: ReadonlyMap<string, Ticks>,
): RecordedDay[] {
  const slots = days.map((day) => new Array<number>(Math.ceil((day.end - day.start) / STEP_SLOT_MS)).fill(0));
  let d = 0;
  for (const { start, value } of samples?.steps ?? []) {
    const mid = start + STEP_SLOT_MS / 4; // the middle of a quarter-hour
    while (d < days.length && mid >= days[d]!.end) d++;
    const day = days[d];
    if (!day) break;
    if (mid < day.start) continue;
    const slot = Math.min(slots[d]!.length - 1, Math.floor((mid - day.start) / STEP_SLOT_MS));
    slots[d]![slot]! += value;
  }
  return days.map((day, i) => {
    const asleep = asleepIn(samples?.sleep ?? [], day);
    const sleep = merge(asleep, STIR_MS);
    const mine = ticks.get(day.date) ?? NO_TICKS;
    const steps = slots[i]!;
    const morning = steps.reduce((sum, count, k) => {
      const mid = day.start + (k + 0.5) * STEP_SLOT_MS;
      return mid >= day.fajr && mid < day.midday ? sum + count : sum;
    }, 0);
    return {
      ...day,
      sleep,
      kept: keptWakes(day, sleep, mine),
      steps,
      fasted: mine.fasted,
      asleep: lengthOf(asleep),
      nap: lengthOf(qaylulah(day, asleep)),
      walked: Math.round(steps.reduce((sum, count) => sum + count, 0)),
      morning: Math.round(morning),
    };
  });
}

/** Where `now` is among `days`: the day holding it, or −1. */
export const dayAt = (days: readonly Span[], now: number) => days.findIndex((day) => now >= day.start && now < day.end);

const average = (values: readonly number[]) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

/** Minutes since the noon before a day's dawn, so a bedtime either side of midnight averages. */
const sinceNoon = (day: IslamicDay, ms: number) => (ms - localDate(addDaysISO(day.date, -1), 12).getTime()) / MINUTE_MS;

/** A usual time of day, as minutes past midnight to the nearest five. */
const clockMinutes = (fromNoon: number | null) => (fromNoon === null ? null : (Math.round(fromNoon / 5) * 5 + 720) % 1440);

export type SleepSummary = {
  /** Mean ms asleep over the nights recorded. */
  average: number;
  /** Minutes past midnight; `null` for someone with no nights to speak of. */
  asleepBy: number | null;
  upAt: number | null;
  tahajjud: number;
  naps: number;
};

export function summarizeSleep(days: readonly RecordedDay[], ticks: ReadonlyMap<string, Ticks>, now: number): SleepSummary | null {
  // A night still going on is not a short night.
  const slept = days.filter((day) => day.asleep > 0 && now >= day.sunrise);
  if (!slept.length) return null;
  const nights = slept.filter((day) => day.sleep[0]!.start < day.sunrise);
  return {
    average: average(slept.map((day) => day.asleep))!,
    asleepBy: clockMinutes(median(nights.map((day) => sinceNoon(day, day.sleep[0]!.start)))),
    upAt: clockMinutes(median(nights.map((day) => sinceNoon(day, day.sleep.filter((span) => span.start < day.sunrise).at(-1)!.end)))),
    tahajjud: days.filter((day) => ticks.get(day.date)?.tahajjud).length,
    naps: days.filter((day) => day.nap > 0).length,
  };
}

export type MovementSummary = {
  average: number;
  morning: number;
  /** Metres. */
  distance: number | null;
  /** Kilocalories. */
  burned: number | null;
  /** Over the days food was logged on, and only once there are enough of them to mean something. */
  eaten: number | null;
};

const LOGGED_DAYS = 3;

export function summarizeMovement(days: readonly RecordedDay[], samples: MonthSamples | undefined, now: number): MovementSummary | null {
  const walked = days.filter((day) => day.walked > 0);
  const closed = walked.filter((day) => day.end <= now);
  // On the first day of a month there is only the running one.
  const counted = closed.length ? closed : walked;
  if (!counted.length || !samples) return null;
  const perDay = (readings: readonly Reading[]) => {
    const whole = readings.filter((reading) => reading.start + DAY_MS <= now);
    return average((whole.length ? whole : readings).map((reading) => reading.value));
  };
  return {
    average: average(counted.map((day) => day.walked))!,
    morning: average(counted.map((day) => day.morning))!,
    distance: perDay(samples.distance),
    burned: perDay(samples.burned),
    eaten: samples.eaten.length >= LOGGED_DAYS ? perDay(samples.eaten) : null,
  };
}

type HeartMonth = {
  /** The month's number in its year, 1–12. */
  month: number;
  name: string;
  ramadan: boolean;
  /** `null` for a month with nothing recorded. */
  reading: { average: number; low: number; high: number } | null;
};

export type HeartSummary = {
  /** The twelve Hijri months up to this one, oldest first. */
  months: HeartMonth[];
  fasting: number | null;
  otherwise: number | null;
  /** The latest VO2 max, in ml/kg·min. */
  fitness: number | null;
};

/** Fewer fasting days than this have no average worth setting beside the others. */
const FASTS_TO_COMPARE = 3;

/** The first day of the Hijri month `back` months before the one holding `iso`. */
export function monthStart(iso: string, back: number): string {
  let range = monthRange(iso);
  for (let i = 0; i < back; i++) range = monthRange(addDaysISO(range.start, -1));
  return range.start;
}

export function summarizeHeart(
  resting: readonly Reading[],
  fitness: readonly Reading[],
  ticks: ReadonlyMap<string, Ticks>,
  today: string,
): HeartSummary | null {
  if (!resting.length && !fitness.length) return null;
  const days = resting.map(({ start, value }) => ({ iso: todayLocalISO(new Date(start)), value }));
  const months: HeartMonth[] = [];
  for (let back = 11; back >= 0; back--) {
    const range = monthRange(monthStart(today, back));
    const values = days.filter(({ iso }) => iso >= range.start && iso <= range.end).map(({ value }) => value);
    months.push({
      month: range.month,
      name: range.monthName,
      ramadan: range.hijri && range.month === RAMADAN,
      reading: values.length ? { average: average(values)!, low: Math.min(...values), high: Math.max(...values) } : null,
    });
  }
  const fasting = days.filter(({ iso }) => ticks.get(iso)?.fasted).map(({ value }) => value);
  const otherwise = days.filter(({ iso }) => !ticks.get(iso)?.fasted).map(({ value }) => value);
  const compare = fasting.length >= FASTS_TO_COMPARE && otherwise.length >= FASTS_TO_COMPARE;
  return {
    months,
    fasting: compare ? average(fasting) : null,
    otherwise: compare ? average(otherwise) : null,
    fitness: fitness.at(-1)?.value ?? null,
  };
}
