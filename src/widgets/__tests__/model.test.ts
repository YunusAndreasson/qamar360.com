import { afterEach, describe, expect, it } from '@jest/globals';

import { addDaysISO, dateSpan, hijriMonthRange, hijriParts, localDate, setHijriOffset, todayLocalISO } from '@/lib/dates';
import { computeMonthSummary, openUnitsOn } from '@/lib/progress';
import { sunsetOn } from '@/lib/sun';
import { card, samples } from '@/widgets/card';
import { dailyReading, lunarReading, lunarTimeline, orbitReading } from '@/widgets/model';

const day = '2026-10-17';
const place = { lat: 59.33, lon: 18.07 };
const habits = ['a', 'b', 'c'].map(id => ({
  id, stack_id: id === 'c' ? null : 'fajr', schedule_days: [0, 1, 2, 3, 4, 5, 6], created_at: null,
}));

afterEach(() => setHijriOffset(0));

describe('Widget taps', () => {
  it.each(Object.values(samples))('opens Today for $kind in every state', sample => {
    const url = 'qamar360:///habits?source=widget';
    expect(sample.url).toBe(url);
    expect(card(sample.kind, 'Reading', 'Open app').url).toBe(url);
  });
});

describe('Moon', () => {
  it('moves to tomorrow at sunset, with the sighting adjustment applied exactly once', () => {
    const sunset = sunsetOn(day, place.lat, place.lon)!;
    for (const offset of [-2, 0, 2]) {
      setHijriOffset(offset);
      for (const delta of [-1, 0]) {
        const { day: n, monthName } = hijriParts(addDaysISO(day, delta + 1), offset)!;
        const reading = lunarReading(new Date(sunset.getTime() + delta), place);
        expect(reading.card.value).toBe(`${n} ${monthName}`);
        expect(reading.card.detail).toContain('White Days');
      }
    }
  });

  it('keeps seven local days in order across a clock change, including polar nights', () => {
    for (const location of [place, { lat: 89, lon: 0 }]) {
      const timeline = lunarTimeline(localDate('2026-10-24', 22), location);
      const times = timeline.map(entry => entry.date.getTime());
      expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
      expect(new Set(timeline.map(entry => todayLocalISO(entry.date))).size).toBe(7);
    }
  });

  it('shows both months when the White Days span a civil month boundary', () => {
    expect(dateSpan('2026-10-30', '2026-11-01')).toBe('Oct 30–Nov 1');
    expect(dateSpan('2026-10-13', '2026-10-15')).toBe('Oct 13–15');
  });
});

describe('Today and Orbit', () => {
  it('counts an unsealed stack once and drops excused units', () => {
    const skipped = new Set(['c']);
    const open = openUnitsOn(habits, new Set(['a']), skipped, day);
    const reading = dailyReading(day, habits, skipped, open, 2, 1);
    expect(reading.card.value).toBe('2 left');
    expect(reading.fraction).toBeCloseTo(1 / 3);
    expect(JSON.stringify(reading)).not.toContain('fajr');
  });

  it('does not celebrate an empty schedule', () => {
    expect(dailyReading(day, [], new Set(), 0, 0, 0).card.value).toBe('None due');
    expect(dailyReading(day, habits, new Set(), 0, 0, 0).card.value).toBe('All done');
    expect(dailyReading(day, [], new Set(), 0, 1, 0).fraction).toBe(1);
  });

  it('preserves the whole-month denominator and protects both degree endpoints', () => {
    const lengths = new Set<number>();
    let date = day;
    for (let i = 0; i < 12; i++) {
      const range = hijriMonthRange(date)!;
      lengths.add(range.length);
      const month = computeMonthSummary(habits, [
        { habit_id: 'a', completed_at: date, count: null, status: 'done' },
      ], date)!;
      expect(orbitReading(date, month, true).fraction).toBeCloseTo(1 / (range.length * 3));
      expect(orbitReading(date, { ...month, thisRate: 0.99999 }, true).card.value).toBe('359°');
      expect(orbitReading(date, { ...month, thisRate: 0.00001 }, true).card.value).toBe('1°');
      expect(orbitReading(date, month, false).card.value).toBe('No habits');
      date = addDaysISO(range.end, 1);
    }
    expect([...lengths].sort((a, b) => a - b)).toEqual([29, 30]);
  });
});
