import { createContext, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useDayRecord } from '@/hooks/use-day-record';
import { useHabits } from '@/hooks/use-habits';
import { useMinuteTick } from '@/hooks/use-minute-tick';
import { useOnStage } from '@/hooks/use-on-stage';
import { usePlace } from '@/hooks/use-place';
import { fetchCompletionRows } from '@/lib/completion-reads';
import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import type { Place } from '@/lib/ephemeris';
import { ALERTS, health, type Alert } from '@/lib/health';
import { exerciseByDay, heartDays, minutesByDay, readRecent, recentDays, sleepDays, type Drawn, type RecentSamples } from '@/lib/health-recent';
import {
  dayAt,
  monthDays,
  monthStart,
  recordDays,
  summarizeHeart,
  summarizeSleep,
  type HeartSummary,
  type MonthDays,
  type MonthSamples,
  type RecordedDay,
  type SleepSummary,
} from '@/lib/health-record';
import { deedHabits, ticksByDay } from '@/lib/health-ticks';
import { answer, fitnessDays, type Answers } from '@/lib/health-verdict';
import { islamicDay, islamicToday, type IslamicDay } from '@/lib/islamic-day';
import { usePreference } from '@/lib/preferences';
import type { CompletionRow } from '@/lib/progress';

/** How far back the months go: a year, so this Ramaḍān can be set beside the last. */
const MONTHS_BACK = 12;
/** Days of sky drawn before the 1st and after the last, out to the screen's edges. */
export const SKY_LEAD = 8;
const SKY_TAIL = 3;
const QUARTER_HOUR = 15;
const HALF_HOUR = 30;
const WHOLE_DAY = 24 * 60;
/** How far back a cardio fitness still counts: the watch works it out only now and then. */
const FITNESS_BACK = 90;

type Shown<T> = { now: T | null; last: T | null };

type Health = {
  /** `none`: this phone has no health store the app can read. `ask`: nothing has been shared yet. */
  access: 'none' | 'checking' | 'ask' | 'open';
  connect: () => Promise<void>;
  connecting: boolean;
  /** Shared before the app read as much as it does now: the system sheet has more to ask. */
  more: boolean;
  /** The first read after connecting, before there is anything to show. */
  loading: boolean;
  error: string | null;
  dismissError: () => void;
  refresh: () => Promise<void>;
  /** How heart, sleep and fitness are, and why. `null` until there has been a read. */
  answers: Answers | null;
  /** The days each of them rests on. Fitness is in steps or in minutes, by whichever decided it, and
   *  `trained` is what it is judged by: steps a day, or a week's minutes with the hard ones twice. */
  drawn: (Record<'heart' | 'sleep' | 'fitness', Drawn> & { trained: { drawn: Drawn; level: number } }) | null;
  month: MonthDays;
  days: RecordedDay[];
  /** The same days with the sky's lead and tail either side. */
  sky: IslamicDay[];
  place: Place;
  now: number;
  /** The running day's place in the month, or −1 in a month that has passed. */
  today: number;
  /** Months before the running one. */
  back: number;
  go: (by: -1 | 1) => void;
  canGo: (by: -1 | 1) => boolean;
  sleep: Shown<SleepSummary>;
  heart: HeartSummary | null;
};

const HealthContext = createContext<Health | null>(null);

async function readMonth(days: readonly IslamicDay[]): Promise<MonthSamples> {
  const from = days[0]!.start;
  const to = Math.min(Date.now(), days.at(-1)!.end);
  const [sleep, steps] = await Promise.all([health!.sleep(from, to), health!.totals('steps', from, to, QUARTER_HOUR)]);
  return { sleep, steps };
}

/** {@link Promise.all}, by name. */
async function byName<T extends Record<string, Promise<unknown>>>(reads: T): Promise<{ [K in keyof T]: Awaited<T[K]> }> {
  const names = Object.keys(reads) as (keyof T)[];
  const values = await Promise.all(names.map((name) => reads[name]));
  return Object.fromEntries(names.map((name, i) => [name, values[i]])) as { [K in keyof T]: Awaited<T[K]> };
}

/** What the three answers are worked out from: the last five weeks. */
async function readAnswers(days: readonly IslamicDay[]): Promise<Omit<RecentSamples, 'resting'>> {
  const from = days[0]!.start;
  const to = Date.now();
  const midnight = localDate(days[0]!.date).getTime();
  const noon = localDate(addDaysISO(days[0]!.date, -1), 12).getTime();
  const longAgo = localDate(addDaysISO(todayLocalISO(), -FITNESS_BACK)).getTime();
  const reads = {
    sleep: health!.sleep(from, to),
    heartRate: health!.averages('heartRate', from, to, HALF_HOUR),
    sdnn: health!.averages('variability', from, to, HALF_HOUR),
    rmssd: health!.averages('variabilityRmssd', from, to, HALF_HOUR),
    breathing: health!.averages('breathing', from, to, HALF_HOUR),
    disturbances: health!.disturbances(from, to),
    // A reading for each night, so counted from noon to noon.
    wristTemperature: health!.daily('wristTemperature', noon, to),
    steps: health!.totals('steps', midnight, to, WHOLE_DAY),
    distance: health!.totals('distance', midnight, to, WHOLE_DAY),
    flights: health!.totals('flights', midnight, to, WHOLE_DAY),
    pushes: health!.totals('pushes', midnight, to, WHOLE_DAY),
    burned: health!.totals('burned', midnight, to, WHOLE_DAY),
    eaten: health!.totals('eaten', midnight, to, WHOLE_DAY),
    daylight: health!.totals('daylight', midnight, to, WHOLE_DAY),
    counted: health!.totals('exercise', midnight, to, WHOLE_DAY),
    workouts: health!.workouts(midnight, to),
    vigorous: health!.vigorous(midnight, to),
    walkingHeart: health!.daily('walkingHeartRate', midnight, to),
    recovery: health!.daily('recovery', midnight, to),
    walkingSpeed: health!.daily('walkingSpeed', midnight, to),
    systolic: health!.daily('systolic', midnight, to),
    diastolic: health!.daily('diastolic', midnight, to),
    weight: health!.daily('weight', midnight, to),
    vo2Max: health!.daily('vo2Max', longAgo, to),
    steadiness: health!.steadiness(longAgo, to),
    alerts: Promise.all(
      ALERTS.map(async (about) => (await health!.alerts(about, from, to)).map(({ start }): Alert => ({ at: start, about }))),
    ).then((found) => found.flat()),
  };
  const { sdnn, rmssd, counted, vigorous, ...read } = await byName(reads);
  return {
    ...read,
    variability: sdnn.length ? sdnn : rmssd,
    exercise: exerciseByDay(counted, read.workouts),
    hard: minutesByDay(vigorous),
    person: health!.person(),
  };
}

/** Everything the tab shows. */
async function readHealth(running: string, recent: readonly IslamicDay[], month: MonthDays, before: MonthDays) {
  const from = localDate(monthStart(running, MONTHS_BACK - 1)).getTime();
  const [more, current, previous, resting, lately] = await Promise.all([
    health!.shouldRequest(),
    readMonth(month.days),
    readMonth(before.days),
    health!.daily('restingHeartRate', from, Date.now()),
    readAnswers(recent),
  ]);
  const { person, ...measured } = lately;
  // What has never been asked for reads as empty. So while there is something left to ask, an empty
  // record means nobody has connected yet, and anything in it means they did, for less than this.
  const shared = [resting, ...Object.values(measured)].some((readings) => readings.length > 0);
  return {
    more,
    shared,
    months: new Map([[month.start, current], [before.start, previous]]),
    lately: { ...measured, person, resting },
  };
}

/**
 * The body's record beside the deeds', by the Islamic day.
 *
 * Health samples live in this provider's state and nowhere else. They are read when the tab is
 * looked at, not at launch, and are gone when the app is closed; reading them again is quick, and
 * storing them would put them in the phone's backup.
 *
 * Mounted afresh for another account or Hijri adjustment (the layout keys it): the month's own
 * boundaries move with the second, and nothing read under the first may outlive it.
 */
export function HealthProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const { habits, today: civilToday } = useHabits();
  const { byDay } = useDayRecord();
  const angle = usePreference('fajrAngle');
  const onStage = useOnStage();

  // Parked while the tab is out of sight, and caught up on return: a phone that sat overnight comes
  // back to its own day.
  const now = useMinuteTick(onStage).getTime();
  const place = usePlace();
  const running = islamicToday(now, place, angle).date;

  const [back, setBack] = useState(0);
  const month = monthDays(monthStart(running, back), place, angle);
  const lastMonth = monthDays(monthStart(running, back + 1), place, angle);
  const recentSky = recentDays(running, place, angle);

  const [access, setAccess] = useState<Health['access']>(health ? 'checking' : 'none');
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [samples, setSamples] = useState<ReadonlyMap<string, MonthSamples>>(new Map());
  const [lately, setLately] = useState<RecentSamples | null>(null);
  const [more, setMore] = useState(false);
  const [history, setHistory] = useState<CompletionRow[]>([]);

  // Only the newest read may land.
  const latest = useRef(0);
  const refresh = async () => {
    if (!health) return;
    const turn = ++latest.current;
    try {
      const read = await readHealth(running, recentSky, month, lastMonth);
      if (turn !== latest.current) return;
      setAccess(read.more && !read.shared ? 'ask' : 'open');
      setMore(read.more);
      setError(null);
      setSamples((held) => new Map([...held, ...read.months]));
      setLately(read.lately);
    } catch {
      if (turn === latest.current) setError('Could not read Apple Health. Pull down to try again.');
    }
  };

  // On arrival, and again when what is on show is another month, place or dawn.
  const shown = [month.start, place.lat, place.lon, angle].join('|');
  const read = useEffectEvent(refresh);
  useEffect(() => {
    if (!onStage) return;
    void (async () => {
      await read();
    })();
  }, [onStage, shown]);

  const connect = async () => {
    if (!health || connecting) return;
    setConnecting(true);
    try {
      await health.request();
      await refresh();
    } catch {
      setError('Could not open Apple Health. Try again.');
    } finally {
      setConnecting(false);
    }
  };

  // The ticks of the deeds that say something about a night or a day's fast: this month's from the
  // record the app already keeps current, the months before it read once.
  const deeds = deedHabits(habits);
  const deedIds = [...deeds.keys()].sort().join(',');
  const since = monthStart(civilToday, MONTHS_BACK);
  useEffect(() => {
    if (!userId || !deedIds || !onStage) return;
    let current = true;
    void (async () => {
      try {
        const rows = await fetchCompletionRows(userId, (q) => q.in('habit_id', deedIds.split(',')).gte('completed_at', since));
        if (current) setHistory(rows);
      } catch {
        // Offline: the months before this one are drawn without their marks until the next visit.
      }
    })();
    return () => {
      current = false;
    };
  }, [userId, deedIds, since, onStage]);

  const recent = monthStart(civilToday, 0);
  const ticks = ticksByDay(
    byDay
      ? [...history.filter((row) => row.completed_at < recent), ...[...byDay.values()].flat().filter((row) => row.completed_at >= recent)]
      : history,
    deeds,
  );

  const shownSamples = samples.get(month.start);
  const lastSamples = samples.get(lastMonth.start);
  const days = recordDays(month.days, shownSamples, ticks);
  const lastDays = recordDays(lastMonth.days, lastSamples, ticks);
  const sky = [
    ...Array.from({ length: SKY_LEAD }, (_, i) => islamicDay(addDaysISO(month.start, i - SKY_LEAD), place, angle)),
    ...month.days,
    ...Array.from({ length: SKY_TAIL }, (_, i) => islamicDay(addDaysISO(month.days.at(-1)!.date, i + 1), place, angle)),
  ];

  const weeks = lately ? readRecent(recentSky, lately) : [];
  const answers = lately ? answer(weeks, lately, now) : null;
  const canGo = (by: -1 | 1) => (by === 1 ? back > 0 : back < MONTHS_BACK);

  return (
    <HealthContext
      value={{
        access,
        connect,
        connecting,
        more,
        loading: access === 'checking' || (access === 'open' && !shownSamples && error === null),
        error,
        dismissError: () => setError(null),
        refresh,
        answers,
        drawn: lately && answers ? { heart: heartDays(lately, now), sleep: sleepDays(weeks, now), ...fitnessDays(lately, answers.fitness.by, now) } : null,
        month,
        days,
        sky,
        place,
        now,
        today: dayAt(month.days, now),
        back,
        go: (by) => {
          if (canGo(by)) setBack(back - by);
        },
        canGo,
        sleep: { now: summarizeSleep(days, ticks, now), last: summarizeSleep(lastDays, ticks, now) },
        heart: lately ? summarizeHeart(lately.resting, ticks, running) : null,
      }}>
      {children}
    </HealthContext>
  );
}

export function useHealth(): Health {
  const value = useContext(HealthContext);
  if (!value) throw new Error('useHealth must be used within a HealthProvider');
  return value;
}
