import { describe, expect, it } from '@jest/globals';

import { addDaysISO, localDate } from '@/lib/dates';
import { spread } from '@/lib/health-month';
import { dayAt, monthDays, recordDays, summarizeHeart, summarizeMovement, summarizeSleep, type MonthSamples } from '@/lib/health-record';
import { deedHabits, ticksByDay } from '@/lib/health-ticks';
import { islamicToday } from '@/lib/islamic-day';
import type { SleepSample } from '@/lib/sleep';

const HOUR = 3_600_000;
const QUARTER = HOUR / 4;
const stockholm = { lat: 59.33, lon: 18.07 };
const month = monthDays('2026-12-27', stockholm, 18)!;
const none = new Map();
const empty: MonthSamples = { sleep: [], steps: [], distance: [], burned: [], eaten: [] };
const later = month.days.at(-1)!.end + 24 * HOUR;

/** A steady walker: `count` steps in every quarter-hour of the whole month. */
const steady = (count: number) => {
  const from = month.days[0]!.start;
  return Array.from({ length: Math.floor((month.days.at(-1)!.end - from) / QUARTER) }, (_, i) => ({ start: from + i * QUARTER, value: count }));
};
const nights = (hours: number): SleepSample[] =>
  month.days.map((day) => ({ start: day.fajr - hours * HOUR, end: day.fajr, stage: 'asleep', source: 'watch' }));

describe('monthDays', () => {
  it('is the whole Hijri month, each day opening where the last one closed', () => {
    expect([29, 30]).toContain(month.days.length);
    month.days.slice(1).forEach((day, i) => expect(Math.abs(day.start - month.days[i]!.end)).toBeLessThan(2 * 60_000));
  });
});

describe('recordDays', () => {
  it('loses no steps between days', () => {
    const steps = steady(10);
    const days = recordDays(month.days, { ...empty, steps }, none);
    const total = days.reduce((sum, day) => sum + day.walked, 0);
    expect(Math.abs(total - steps.length * 10)).toBeLessThanOrEqual(days.length * 10);
  });

  it('counts the morning from Fajr to midday', () => {
    const day = month.days[4]!;
    const steps = [
      { start: day.fajr - 2 * HOUR, value: 100 },
      { start: day.fajr + 2 * HOUR, value: 1000 },
      { start: day.midday + 2 * HOUR, value: 500 },
    ];
    const read = recordDays(month.days, { ...empty, steps }, none)[4]!;
    expect(read.walked).toBe(1600);
    expect(read.morning).toBe(1000);
  });

  it('has nothing to say about a month never read', () => {
    const days = recordDays(month.days, undefined, none);
    expect(days.every((day) => day.asleep === 0 && day.walked === 0 && day.sleep.length === 0)).toBe(true);
    expect(summarizeSleep(days, none, later)).toBeNull();
    expect(summarizeMovement(days, undefined, later)).toBeNull();
  });
});

describe('summaries', () => {
  it('averages the nights that were recorded, not the ones that weren’t', () => {
    const some = nights(7).filter((_, i) => i % 3 === 0);
    const days = recordDays(month.days, { ...empty, sleep: some }, none);
    expect(summarizeSleep(days, none, later)!.average).toBeCloseTo(7 * HOUR, -3);
  });

  it('leaves out a night still going on and a day not yet closed', () => {
    const running = month.days[10]!;
    const now = running.fajr - HOUR;
    const sleep = [...nights(8).slice(0, 10), { start: now - HOUR, end: now, stage: 'asleep' as const, source: 'watch' }];
    const steps = steady(10).filter((step) => step.start < now);
    const days = recordDays(month.days, { ...empty, sleep, steps }, none);
    expect(summarizeSleep(days, none, now)!.average).toBeCloseTo(8 * HOUR, -3);
    expect(summarizeMovement(days, { ...empty, steps }, now)!.average).toBeGreaterThan(930);
    expect(dayAt(month.days, now)).toBe(10);
  });

  it('reads bedtimes across midnight as one evening', () => {
    const sleep = month.days.map((day, i): SleepSample => {
      const midnight = localDate(day.date).getTime();
      return { start: midnight + (i % 2 ? 30 : -30) * 60_000, end: midnight + 6 * HOUR, stage: 'asleep', source: 'watch' };
    });
    const { asleepBy, upAt } = summarizeSleep(recordDays(month.days, { ...empty, sleep }, none), none, later)!;
    expect([23 * 60 + 30, 30]).toContain(asleepBy);
    expect(upAt).toBe(6 * 60);
  });

  it('gives food an average only once enough days were logged', () => {
    const steps = steady(10);
    const days = recordDays(month.days, { ...empty, steps }, none);
    const eaten = [0, 1, 2].map((i) => ({ start: month.days[i]!.start, value: 2000 }));
    expect(summarizeMovement(days, { ...empty, steps, eaten: eaten.slice(0, 2) }, later)!.eaten).toBeNull();
    expect(summarizeMovement(days, { ...empty, steps, eaten }, later)!.eaten).toBe(2000);
  });
});

describe('summarizeHeart', () => {
  const today = '2026-12-27';
  const resting = Array.from({ length: 60 }, (_, i) => ({ start: localDate(addDaysISO(today, -i), 0).getTime(), value: i < 5 ? 55 : 60 })).reverse();

  it('is twelve months, empty ones included', () => {
    const { months } = summarizeHeart(resting, [], none, today)!;
    expect(months).toHaveLength(12);
    expect(months[0]!.reading).toBeNull();
    expect(months.at(-1)!.reading).toMatchObject({ low: 55, high: 60 });
    expect(months.filter((m) => m.ramadan)).toHaveLength(1);
  });

  it('sets fasting days beside the others only when there are enough of them', () => {
    const fasts = (n: number) => new Map(Array.from({ length: n }, (_, i) => [addDaysISO(today, -i), { tahajjud: false, fajr: false, fasted: true }]));
    expect(summarizeHeart(resting, [], fasts(2), today)!.fasting).toBeNull();
    expect(summarizeHeart(resting, [], fasts(5), today)).toMatchObject({ fasting: 55, otherwise: 60 });
  });
});

describe('ticks', () => {
  const habits = [
    { id: 'a', name: 'My night prayer', preset_id: 'tahajjud' },
    { id: 'b', name: 'prayed fajr ON time', preset_id: null },
    { id: 'c', name: 'Break fast with dates', preset_id: null },
  ];

  it('knows a deed by its preset, or by carrying the preset’s own name', () => {
    expect([...deedHabits(habits)]).toEqual([['a', 'tahajjud'], ['b', 'fajr']]);
  });

  it('takes done days only', () => {
    const rows = [
      { habit_id: 'a', completed_at: '2026-12-20', status: 'done', count: null },
      { habit_id: 'b', completed_at: '2026-12-20', status: 'skipped', count: null },
      { habit_id: 'c', completed_at: '2026-12-21', status: 'done', count: null },
    ];
    expect([...ticksByDay(rows, deedHabits(habits))]).toEqual([['2026-12-20', { tahajjud: true, fajr: false, fasted: false }]]);
  });
});

describe('islamicToday', () => {
  it('turns at Maghrib', () => {
    const { end, date } = month.days[3]!;
    expect(islamicToday(end - 60_000, stockholm).date).toBe(date);
    expect(islamicToday(end + 60_000, stockholm).date).toBe(addDaysISO(date, 1));
  });
});

describe('spread', () => {
  it('leaves lines alone that already stand apart', () => {
    expect(spread([10, 40, 70], 18)).toEqual([10, 40, 70]);
  });

  it('parts lines that collide, in order, around where they wanted to be', () => {
    const [suhur, tahajjud, fajr, up] = spread([113, 120, 89, 60], 18) as [number, number, number, number];
    const down = [up, fajr, suhur, tahajjud];
    down.slice(1).forEach((y, i) => expect(y - down[i]!).toBeGreaterThanOrEqual(18 - 1e-9));
    expect(Math.abs(suhur - 113)).toBeLessThan(10);
    expect(up).toBe(60);
  });
});
