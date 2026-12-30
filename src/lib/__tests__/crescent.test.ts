import { describe, expect, it } from '@jest/globals';

import { bearingInSky, crescentAfter, odehV, odehVerdict } from '@/lib/crescent';

import reference from './crescent-reference.json';

/**
 * Rows from `scripts/crescent-reference.py` (Skyfield, JPL DE440s), chosen so every city has an
 * evening near each edge of the criterion.
 *
 * The whole run, 2,160 evenings over the new moons of June 2026 to May 2029 in twelve cities from
 * 53°S to 70°N: the verdict was the same on every evening both gave one. Moonset was within 1 second
 * (3 above 60°N), sunset within 4 (32 above 60°N, where the sun skims the horizon), the height above
 * the sun within 0.03°, V within 0.03. The one difference was a moon grazing Tromsø's horizon in May.
 * Both now read a crescent wider than Odeh's table at the table's edge, and end a night at sunrise.
 */
type Row = [string, number, number, string, string, string | null, number, number, number, string];

describe('crescentAfter, against JPL’s ephemeris', () => {
  it.each(reference as Row[])('%s (%d, %d) after %s', (_, lat, lon, noon, sunset, moonset, arcv, width, az, verdict) => {
    const got = crescentAfter(new Date(noon), lat, lon)!;
    const off = (date: Date | null, iso: string) => Math.abs(date!.getTime() - Date.parse(iso)) / 1000;
    expect(off(got.sunset, sunset)).toBeLessThan(40);
    if (moonset) expect(off(got.moonset, moonset)).toBeLessThan(5);
    else expect(got.moonset).toBeNull();
    expect(Math.abs(got.arcv - arcv)).toBeLessThan(0.03);
    expect(Math.abs(got.width - width)).toBeLessThan(0.002);
    expect(Math.abs(got.moonAz - az)).toBeLessThan(0.15);
    expect(got.verdict).toBe(verdict);
  });
});

describe('what stands in the way', () => {
  it('says the new moon is still to come', () => {
    // New moon on 6 February 2027 at 15:56 UTC; Jakarta's sun is down by 11:20.
    const evening = crescentAfter(new Date('2027-02-06T05:00:00Z'), -6.167, 106.8)!;
    expect(evening).toMatchObject({ verdict: 'none', because: 'before-new-moon' });
    expect(evening.ageHours).toBeLessThan(0);
  });

  it('has a reason exactly when there is nothing to see', () => {
    for (const [, lat, lon, noon] of reference as Row[]) {
      const { verdict, because } = crescentAfter(new Date(noon), lat, lon)!;
      expect(because === null).toBe(verdict !== 'none');
    }
  });

  it('gives no evening where the sun doesn’t set', () => {
    expect(crescentAfter(new Date('2027-06-05T11:00:00Z'), 69.65, 18.96)).toBeNull();
    expect(crescentAfter(new Date('2026-12-10T11:00:00Z'), 69.65, 18.96)).toBeNull();
  });
});

describe('far north', () => {
  const NUUK = [64.183, -51.75] as const;

  it('ends the looking at sunrise where the moon outlasts the night', () => {
    // It called this moon, 20° up at sunset, one that "goes down before the sun", or best seen at noon.
    const evening = crescentAfter(new Date('2027-05-08T14:00:00Z'), ...NUUK)!;
    expect(evening.moonset).toBeNull();
    expect(evening.verdict).toBe('eye');
    expect(evening.until!.getTime() - evening.sunset.getTime()).toBeLessThan(8 * 3_600_000);
    expect(evening.sunAlt).toBeLessThan(-3);
  });

  it('never calls a moon easy that is on the horizon as the sun goes down', () => {
    // Anchorage, a 60-hour moon that sets a minute after the sun.
    const evening = crescentAfter(new Date('2026-08-14T20:00:00Z'), 61.218, -149.9)!;
    expect(evening.width).toBeGreaterThan(0.9);
    expect(evening.moonAlt).toBeLessThan(1);
    expect(evening.verdict).toBe('none');
  });
});

describe('Odeh’s criterion', () => {
  it('falls into his zones at his limits', () => {
    expect([5.65, 5.64, 2, 1.99, -0.96, -0.97].map(odehVerdict)).toEqual(['eye', 'maybe', 'maybe', 'optics', 'optics', 'none']);
  });

  it('asks less height of a wider crescent', () => {
    const needed = [0.1, 0.3, 0.5, 0.7, 0.9].map((width) => -odehV(0, width));
    expect(needed).toEqual([...needed].sort((a, b) => b - a));
    expect(needed[0]).toBeCloseTo(6.54, 2);
    // His table stops at 0.9'; past it the fitted curve would ask for less than no height at all.
    expect(odehV(0, 3)).toBe(odehV(0, 0.9));
  });
});

describe('which way the lit edge faces', () => {
  it('reads clockwise from straight up', () => {
    const moon = { alt: 10, az: 250 };
    expect(bearingInSky(moon, { alt: 20, az: 250 })).toBeCloseTo(0, 5);
    expect(bearingInSky(moon, { alt: -5, az: 250 })).toBeCloseTo(180, 5);
    expect(bearingInSky(moon, { alt: 10, az: 260 })).toBeGreaterThan(85);
    expect(bearingInSky(moon, { alt: 10, az: 260 })).toBeLessThan(95);
  });

  it('lies like a bowl near the equator and leans in the north', () => {
    const lagos = crescentAfter(new Date('2027-03-09T12:00:00Z'), 6.45, 3.4)!;
    const stockholm = crescentAfter(new Date('2026-10-12T11:00:00Z'), 59.333, 18.05)!;
    expect(Math.abs(lagos.litAngle - 180)).toBeLessThan(35);
    expect(Math.abs(stockholm.litAngle - 180)).toBeGreaterThan(45);
  });
});
