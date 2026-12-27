import { createContext, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useDayRecord } from '@/hooks/use-day-record';
import { useHabits } from '@/hooks/use-habits';
import { useMinuteTick } from '@/hooks/use-minute-tick';
import { useOnStage } from '@/hooks/use-on-stage';
import { usePlace } from '@/hooks/use-place';
import { fetchCompletionRows } from '@/lib/completion-reads';
import { addDaysISO, localDate } from '@/lib/dates';
import type { Place } from '@/lib/ephemeris';
import { health, type Reading } from '@/lib/health';
import {
  dayAt,
  monthDays,
  monthStart,
  recordDays,
  summarizeHeart,
  summarizeMovement,
  summarizeSleep,
  type HeartSummary,
  type MonthDays,
  type MonthSamples,
  type MovementSummary,
  type RecordedDay,
  type SleepSummary,
} from '@/lib/health-record';
import { deedHabits, ticksByDay } from '@/lib/health-ticks';
import { islamicDay, islamicToday, type IslamicDay } from '@/lib/islamic-day';
import { usePreference } from '@/lib/preferences';
import type { CompletionRow } from '@/lib/progress';

/** How far back the months go: a year, so this Ramaḍān can be set beside the last. */
const MONTHS_BACK = 12;
/** Days of sky drawn before the 1st and after the last, out to the screen's edges. */
export const SKY_LEAD = 8;
const SKY_TAIL = 3;
const QUARTER_HOUR = 15;
const WHOLE_DAY = 24 * 60;

type Shown<T> = { now: T | null; last: T | null };

type Health = {
  /** `none`: this phone has no health store the app can read. `ask`: it hasn't been asked for. */
  access: 'none' | 'checking' | 'ask' | 'open';
  connect: () => Promise<void>;
  connecting: boolean;
  /** The first read after connecting, before there is anything to show. */
  loading: boolean;
  error: string | null;
  dismissError: () => void;
  refresh: () => Promise<void>;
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
  movement: Shown<MovementSummary>;
  heart: HeartSummary | null;
};

const HealthContext = createContext<Health | null>(null);

async function readMonth(days: readonly IslamicDay[]): Promise<MonthSamples> {
  const from = days[0]!.start;
  const to = Math.min(Date.now(), days.at(-1)!.end);
  const [sleep, steps, distance, burned, eaten] = await Promise.all([
    health!.sleep(from, to),
    health!.totals('steps', from, to, QUARTER_HOUR),
    health!.totals('distance', from, to, WHOLE_DAY),
    health!.totals('burned', from, to, WHOLE_DAY),
    health!.totals('eaten', from, to, WHOLE_DAY),
  ]);
  return { sleep, steps, distance, burned, eaten };
}

/** Everything the tab shows, or `null` while the system sheet has yet to be answered. */
async function readHealth(running: string, month: MonthDays, before: MonthDays | null) {
  if (await health!.shouldRequest()) return null;
  const from = localDate(monthStart(running, MONTHS_BACK - 1) ?? running).getTime();
  const to = Date.now();
  const [current, previous, resting, fitness] = await Promise.all([
    readMonth(month.days),
    before ? readMonth(before.days) : null,
    health!.daily('restingHeartRate', from, to),
    health!.daily('vo2Max', from, to),
  ]);
  const months = new Map([[month.start, current]]);
  if (before && previous) months.set(before.start, previous);
  return { months, heart: { resting, fitness } };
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
  const start = monthStart(running, back) ?? running;
  const lastStart = monthStart(running, back + 1);
  // `running` is always a day of some Hijri month where the calendar exists; the layout doesn't
  // mount this where it doesn't.
  const month = monthDays(start, place, angle)!;
  const lastMonth = lastStart ? monthDays(lastStart, place, angle) : null;

  const [access, setAccess] = useState<Health['access']>(health ? 'checking' : 'none');
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [samples, setSamples] = useState<ReadonlyMap<string, MonthSamples>>(new Map());
  const [heartReadings, setHeartReadings] = useState<{ resting: Reading[]; fitness: Reading[] } | null>(null);
  const [history, setHistory] = useState<CompletionRow[]>([]);

  // Only the newest read may land.
  const latest = useRef(0);
  const refresh = async () => {
    if (!health) return;
    const turn = ++latest.current;
    try {
      const read = await readHealth(running, month, lastMonth);
      if (turn !== latest.current) return;
      setAccess(read ? 'open' : 'ask');
      setError(null);
      if (!read) return;
      setSamples((held) => new Map([...held, ...read.months]));
      setHeartReadings(read.heart);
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
  const since = monthStart(civilToday, MONTHS_BACK) ?? civilToday;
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

  const recent = monthStart(civilToday, 0) ?? civilToday;
  const ticks = ticksByDay(
    byDay
      ? [...history.filter((row) => row.completed_at < recent), ...[...byDay.values()].flat().filter((row) => row.completed_at >= recent)]
      : history,
    deeds,
  );

  const shownSamples = samples.get(month.start);
  const lastSamples = lastMonth ? samples.get(lastMonth.start) : undefined;
  const days = recordDays(month.days, shownSamples, ticks);
  const lastDays = lastMonth ? recordDays(lastMonth.days, lastSamples, ticks) : [];
  const sky = [
    ...Array.from({ length: SKY_LEAD }, (_, i) => islamicDay(addDaysISO(month.start, i - SKY_LEAD), place, angle)),
    ...month.days,
    ...Array.from({ length: SKY_TAIL }, (_, i) => islamicDay(addDaysISO(month.days.at(-1)!.date, i + 1), place, angle)),
  ];

  const canGo = (by: -1 | 1) => (by === 1 ? back > 0 : back < MONTHS_BACK);

  return (
    <HealthContext
      value={{
        access,
        connect,
        connecting,
        loading: access === 'checking' || (access === 'open' && !shownSamples && error === null),
        error,
        dismissError: () => setError(null),
        refresh,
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
        movement: { now: summarizeMovement(days, shownSamples, now), last: summarizeMovement(lastDays, lastSamples, now) },
        heart: heartReadings ? summarizeHeart(heartReadings.resting, heartReadings.fitness, ticks, running) : null,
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
