import { describe, expect, it } from '@jest/globals';

import { islamicDay } from '@/lib/islamic-day';
import { keptWakes, lengthOf, merge, qaylulah, sleepIn, type SleepSample, type Ticks } from '@/lib/sleep';

const MIN = 60_000;
const HOUR = 60 * MIN;
const day = islamicDay('2026-12-27', { lat: 59.33, lon: 18.07 });
const none: Ticks = { tahajjud: false, fajr: false, fasted: false };

const asleep = (start: number, end: number, source = 'watch'): SleepSample => ({ start, end, stage: 'asleep', source });

describe('sleepIn', () => {
  it('reads a night from one source, never the sum of two', () => {
    const from = day.fajr - 7 * HOUR;
    const samples = [asleep(from, from + 6 * HOUR), asleep(from - 20 * MIN, from + 5 * HOUR, 'phone')];
    expect(lengthOf(sleepIn(samples, day).asleep)).toBe(6 * HOUR);
  });

  it('counts a source’s own overlapping stages once', () => {
    const from = day.fajr - 6 * HOUR;
    expect(lengthOf(sleepIn([asleep(from, from + 3 * HOUR), asleep(from + 2 * HOUR, from + 5 * HOUR)], day).asleep)).toBe(5 * HOUR);
  });

  it('does not pass time in bed or awake off as sleep', () => {
    const from = day.fajr - 6 * HOUR;
    const samples: SleepSample[] = [
      { ...asleep(from, from + 5 * HOUR), stage: 'inBed' },
      { ...asleep(from, from + HOUR), stage: 'awake' },
    ];
    expect(sleepIn(samples, day).asleep).toEqual([]);
  });

  it('keeps to its own day', () => {
    expect(lengthOf(sleepIn([asleep(day.start - HOUR, day.start + HOUR)], day).asleep)).toBe(HOUR);
  });
});

describe('merge', () => {
  it('closes a gap no wider than asked, and no other', () => {
    expect(merge([{ start: 0, end: 10 }, { start: 15, end: 20 }], 5)).toEqual([{ start: 0, end: 20 }]);
    expect(merge([{ start: 0, end: 10 }, { start: 16, end: 20 }], 5)).toHaveLength(2);
  });
});

describe('keptWakes', () => {
  // Down early, up in the last third, down again, up through Fajr, down once more.
  const night = [
    { start: day.start + 5 * HOUR, end: day.lastThird + 30 * MIN },
    { start: day.lastThird + 75 * MIN, end: day.fajr + 5 * MIN },
    { start: day.fajr + 40 * MIN, end: day.sunrise + HOUR },
  ];
  const tahajjud = { start: night[0]!.end, end: night[1]!.start };
  const fajr = { start: night[1]!.end, end: night[2]!.start };

  it('marks nothing without a tick, however prayer-like the wake', () => {
    expect(keptWakes(day, night, none)).toEqual([]);
  });

  it('gives each deed the wake it fell in', () => {
    expect(keptWakes(day, night, { ...none, tahajjud: true })).toEqual([tahajjud]);
    expect(keptWakes(day, night, { ...none, fajr: true })).toEqual([fajr]);
    expect(keptWakes(day, night, { ...none, tahajjud: true, fajr: true })).toEqual([tahajjud, fajr]);
  });

  it('claims one wake of a broken night, not all of them', () => {
    const broken = [
      { start: day.start + 4 * HOUR, end: day.lastThird - 3 * HOUR },
      { start: day.lastThird - 2.5 * HOUR, end: day.lastThird - HOUR },
      { start: day.lastThird - 40 * MIN, end: day.lastThird + 30 * MIN },
      { start: day.lastThird + 60 * MIN, end: day.fajr },
    ];
    expect(keptWakes(day, broken, { ...none, tahajjud: true })).toEqual([{ start: broken[2]!.end, end: broken[3]!.start }]);
  });

  it('marks nothing for a tick with no wake to stand on', () => {
    expect(keptWakes(day, [{ start: day.start + 5 * HOUR, end: day.sunrise }], { tahajjud: true, fajr: true, fasted: true })).toEqual([]);
  });

  it('does not call a long day between two sleeps a wake', () => {
    const shift = [
      { start: day.start + HOUR, end: day.start + 3 * HOUR },
      { start: day.sunrise + HOUR, end: day.midday },
    ];
    expect(keptWakes(day, shift, { ...none, tahajjud: true })).toEqual([]);
  });
});

describe('qaylulah', () => {
  it('is a short rest begun around midday', () => {
    const rest = { start: day.midday + 10 * MIN, end: day.midday + 40 * MIN };
    expect(qaylulah(day, [{ start: day.start + 5 * HOUR, end: day.sunrise }, rest])).toEqual([rest]);
  });

  it('is not a late morning, nor a day sleeper’s sleep', () => {
    expect(qaylulah(day, [{ start: day.sunrise, end: day.midday + HOUR }])).toEqual([]);
    expect(qaylulah(day, [{ start: day.midday, end: day.midday + 5 * HOUR }])).toEqual([]);
  });
});
