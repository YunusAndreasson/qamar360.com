import { describe, expect, it } from '@jest/globals';
import { Body, Equator, Horizon, Observer, SearchAltitude, SearchRiseSet } from 'astronomy-engine';

import { addDaysISO, localDate, todayLocalISO } from '../dates';
import { sunAltitude } from '../ephemeris';
import { islamicDay } from '../islamic-day';

const PLACES = {
  makkah: { lat: 21.42, lon: 39.83 },
  jakarta: { lat: -6.2, lon: 106.8 },
  istanbul: { lat: 41, lon: 29 },
  stockholm: { lat: 59.33, lon: 18.05 },
  capeTown: { lat: -33.9, lon: 18.4 },
  newYork: { lat: 40.7, lon: -74 },
};
const START = Date.UTC(2026, 11, 27);
const HOUR = 3_600_000;

describe('the low-precision sun', () => {
  it.each(Object.entries(PLACES))('stays with the engine over %s for two years', (_, place) => {
    const observer = new Observer(place.lat, place.lon, 0);
    let worst = 0;
    for (let i = 0; i < 700; i++) {
      const at = START + i * 25.3 * HOUR;
      const sun = Equator(Body.Sun, new Date(at), observer, true, true);
      // Without a refraction argument the engine gives the plain altitude, as this does.
      worst = Math.max(worst, Math.abs(Horizon(new Date(at), observer, sun.ra, sun.dec).altitude - sunAltitude(at, place)));
    }
    expect(worst).toBeLessThan(0.05);
  });
});

describe('islamicDay', () => {
  // The transit nearest the device's noon only names the intended day for a place near the
  // device's own zone, so each place is read on its own clock by shifting the date it is asked for.
  const days = ['2026-12-21', '2027-03-20', '2027-06-21', '2027-09-22'];

  it.each(Object.entries(PLACES))('puts sunset, sunrise and dawn within two minutes over %s', (_, place) => {
    const observer = new Observer(place.lat, place.lon, 0);
    for (const date of days) {
      const day = islamicDay(date, place);
      const near = (found: { date: Date } | null, ms: number) =>
        expect(Math.abs((found?.date.getTime() ?? 0) - ms)).toBeLessThan(2 * 60_000);
      near(SearchRiseSet(Body.Sun, observer, -1, new Date(day.start - HOUR), 1), day.start);
      near(SearchRiseSet(Body.Sun, observer, 1, new Date(day.sunrise - HOUR), 1), day.sunrise);
      near(SearchRiseSet(Body.Sun, observer, -1, new Date(day.end - HOUR), 1), day.end);
      if (!day.estimated) near(SearchAltitude(Body.Sun, observer, 1, new Date(day.fajr - HOUR), 1, -18), day.fajr);
    }
  });

  it('keeps its parts in order, joined to the next day, in every season and at every latitude', () => {
    for (const lat of [-54, -20, 0, 21, 45, 52, 60, 66, 70, 78]) {
      let last: number | null = null;
      for (let i = 0; i < 366; i++) {
        const day = islamicDay(addDaysISO('2027-01-01', i), { lat, lon: 18 });
        const order = [day.start, day.lastThird, day.fajr, day.sunrise, day.midday, day.end];
        expect(order).toEqual([...order].sort((a, b) => a - b));
        expect(day.end - day.start).toBeGreaterThan(22 * HOUR);
        expect(day.end - day.start).toBeLessThan(26 * HOUR);
        // Where the polar stand-in begins and ends the join is allowed to jump.
        if (last !== null && Math.abs(lat) < 60) expect(Math.abs(day.start - last)).toBeLessThan(60_000);
        last = day.end;
      }
    }
  });

  it('marks the dawn as estimated only where the sun does not reach the angle', () => {
    expect(islamicDay('2027-06-21', PLACES.stockholm).estimated).toBe(true);
    expect(islamicDay('2026-12-21', PLACES.stockholm).estimated).toBe(false);
    expect(islamicDay('2027-06-21', PLACES.makkah).estimated).toBe(false);
    expect(islamicDay('2027-06-21', { lat: 69.6, lon: 18.9 }).estimated).toBe(true);
  });

  it('takes a northern dawn from summer to autumn without a step', () => {
    // The dawn moves against the sunrise by minutes a day, whichever rule is in force.
    for (const lat of [50, 55.6, 59.33, 64]) {
      let last: number | null = null;
      for (let i = 0; i < 366; i++) {
        const day = islamicDay(addDaysISO('2027-01-01', i), { lat, lon: 18 });
        const before = day.sunrise - day.fajr;
        if (last !== null) expect(Math.abs(before - last)).toBeLessThan(12 * 60_000);
        last = before;
      }
    }
  });

  it('agrees at midsummer with the share of the night that latitude 45° gives', () => {
    const at45 = islamicDay('2027-06-21', { lat: 45, lon: 18.05 });
    const share = (at45.sunrise - at45.fajr) / (at45.sunrise - at45.start);
    const day = islamicDay('2027-06-21', PLACES.stockholm);
    const council = day.sunrise - share * (day.sunrise - day.start);
    expect(at45.estimated).toBe(false);
    expect(Math.abs(council - day.fajr)).toBeLessThan(10 * 60_000);
  });

  it('names a day by the civil date of its midday', () => {
    const zone = -new Date(START).getTimezoneOffset() / 60;
    const here = { lat: 40, lon: zone * 15 };
    for (let i = 0; i < 366; i += 7) {
      const date = addDaysISO('2027-01-01', i);
      const day = islamicDay(date, here);
      expect(todayLocalISO(new Date(day.midday))).toBe(date);
      expect(Math.abs(day.midday - localDate(date, 12).getTime())).toBeLessThan(2 * HOUR);
    }
  });
});
