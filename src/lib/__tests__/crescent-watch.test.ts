import { describe, expect, it } from '@jest/globals';

import { brightPlanets, type CrescentSighting } from '@/lib/crescent';
import { fitScene, MOON_R, moonTrack, placePlanets } from '@/lib/crescent-scene';
import {
  besideSunset,
  compassPoint,
  crescentTonight,
  crescentWatch,
  handMeasure,
  litEdge,
  openingEvening,
  tonightISO,
  tonightLine,
  verdictCopy,
} from '@/lib/crescent-watch';
import { addDaysISO, hijriParts, localDate, setHijriOffset } from '@/lib/dates';

const STOCKHOLM = [59.333, 18.05] as const;
const TROMSO = [69.65, 18.967] as const;

describe('crescentWatch', () => {
  it('opens on the 29th and closes on the first evening anyone can see it', () => {
    // Ramaḍān 1448 in Stockholm. On the 29th of Shaʿbān the sun sets 40 minutes before the new moon.
    const watch = crescentWatch('2027-01-25', localDate('2027-01-25', 10), ...STOCKHOLM)!;
    expect(watch.monthName).toBe('Ramaḍān');
    expect(watch.evenings.map(({ iso }) => iso)).toEqual(['2027-02-06', '2027-02-07', '2027-02-08']);
    expect(hijriParts('2027-02-06')).toMatchObject({ day: 29, month: 8 });
    expect(watch.evenings.map(({ sighting }) => sighting!.verdict)).toEqual(['none', 'maybe', 'eye']);
    expect(verdictCopy(watch.evenings[0]!).body).toMatch(/new moon is at 4:56/);
  });

  it('stays on the month whose last evening is still ahead, though the calendar has turned', () => {
    const at = (iso: string, hour: number) => crescentWatch(iso, localDate(iso, hour), ...STOCKHOLM)!.monthName;
    expect(at('2027-02-08', 12)).toBe('Ramaḍān');
    expect(hijriParts('2027-02-08')).toMatchObject({ day: 1, month: 9 });
    expect(at('2027-02-08', 23)).toBe('Shawwāl');
  });

  it('always has something to show, every day of two years', () => {
    for (let i = 0; i < 710; i += 3) {
      const iso = addDaysISO('2026-06-20', i);
      const now = localDate(iso, 12);
      const watch = crescentWatch(iso, now, ...STOCKHOLM)!;
      expect(watch.evenings.length).toBeGreaterThan(0);
      expect(watch.evenings.length).toBeLessThanOrEqual(4);
      expect(watch.evenings.at(-1)!.iso >= iso).toBe(true);
      expect(watch.monthName).not.toBe('');
    }
  });

  it('follows the user’s own adjustment to the calendar', () => {
    try {
      setHijriOffset(-1);
      const watch = crescentWatch('2027-01-25', localDate('2027-01-25', 10), ...STOCKHOLM)!;
      // The 29th falls a day later.
      expect(watch.evenings.map(({ iso }) => iso)).toEqual(['2027-02-07', '2027-02-08']);
    } finally {
      setHijriOffset(0);
    }
  });

  it('survives a place with no sunset', () => {
    const watch = crescentWatch('2027-06-01', localDate('2027-06-01', 10), ...TROMSO)!;
    expect(watch.evenings.every(({ sighting }) => sighting === null)).toBe(true);
    expect(verdictCopy(watch.evenings[0]!).title).toBe('No sunset this evening');
  });
});

describe('openingEvening', () => {
  const watch = crescentWatch('2027-01-02', localDate('2027-01-02', 10), ...STOCKHOLM)!; // too thin on the 8th, easy on the 9th
  it('opens ahead of time on the evening worth going out', () => {
    expect(watch.evenings[openingEvening(watch, '2027-01-02', localDate('2027-01-02', 10))]!.iso).toBe('2027-01-09');
  });
  it('opens on tonight on the night itself, whatever it holds', () => {
    expect(watch.evenings[openingEvening(watch, '2027-01-08', localDate('2027-01-08', 10))]!.iso).toBe('2027-01-08');
  });
});

describe('crescentTonight', () => {
  const tonight = (iso: string, hour: number) => crescentTonight(iso, localDate(iso, hour), ...STOCKHOLM);
  it('invites on the evenings there is something to find, until the moon is down', () => {
    expect(tonight('2027-02-07', 9)?.monthName).toBe('Ramaḍān');
    expect(tonight('2027-02-08', 9)?.monthName).toBe('Ramaḍān');
    expect(tonight('2027-02-08', 23)).toBeNull();
  });
  it('keeps quiet on a 29th with nothing to see, and on every ordinary day', () => {
    expect(tonight('2027-01-08', 9)).toBeNull();
    for (const iso of ['2027-01-20', '2027-02-06', '2027-02-09', '2027-02-10']) expect(tonight(iso, 9)).toBeNull();
  });
});

describe('a moon still up past midnight', () => {
  // Far west of a zone's meridian in midsummer: the moon of 24 June 2028 sets at 00:08.
  const PLACE = [43.37, -13] as const;
  const at = (iso: string, hour: number, minute = 0) => localDate(iso, hour, minute);

  it('is still tonight’s until it sets', () => {
    const watch = crescentWatch('2028-06-24', at('2028-06-24', 12), ...PLACE)!;
    const evening = watch.evenings.find(({ iso }) => iso === '2028-06-24')!;
    expect(evening.sighting!.until!.getTime()).toBeGreaterThan(at('2028-06-25', 0, 3).getTime());
    expect(tonightISO(watch, '2028-06-25', at('2028-06-25', 0, 3))).toBe('2028-06-24');
    expect(crescentTonight('2028-06-25', at('2028-06-25', 0, 3), ...PLACE)?.sighting).toBe(evening.sighting);
    expect(watch.evenings[openingEvening(watch, '2028-06-25', at('2028-06-25', 0, 3))]).toBe(evening);
    expect(tonightISO(watch, '2028-06-25', at('2028-06-25', 9))).toBe('2028-06-25');
  });
});

describe('the row and the screen', () => {
  it('agree at every hour, on every calendar adjustment', () => {
    try {
      for (const offset of [0, -2, 2]) {
        setHijriOffset(offset);
        for (let i = 0; i < 240; i++) {
          const iso = addDaysISO('2026-06-20', i);
          for (const hour of [0, 9, 21, 23]) {
            const now = localDate(iso, hour);
            const watch = crescentWatch(iso, now, ...STOCKHOLM)!;
            const evening = watch.evenings[openingEvening(watch, iso, now)]!;
            const { sighting } = evening;
            const isOn = evening.iso === tonightISO(watch, iso, now) && !!sighting?.until && sighting.verdict !== 'none';
            const row = crescentTonight(iso, now, ...STOCKHOLM);
            expect([iso, hour, offset, row?.sighting ?? null]).toEqual([iso, hour, offset, isOn ? sighting : null]);
          }
        }
      }
    } finally {
      setHijriOffset(0);
    }
  });
});

describe('the words', () => {
  const evenings = Array.from({ length: 24 }, (_, i) => addDaysISO('2026-06-20', i * 29)).flatMap(
    (iso) => crescentWatch(iso, localDate(iso, 12), ...STOCKHOLM)!.evenings,
  );

  it('never say that a month begins', () => {
    for (const evening of evenings) {
      const { title, body } = verdictCopy(evening);
      const said = [title, body, evening.sighting ? tonightLine(evening.sighting) : ''].join(' ');
      expect(said).not.toMatch(/month|begins|starts|fast|eid|ramaḍān/i);
    }
  });

  it('ask for the sun to be down before binoculars come out', () => {
    const optical = evenings.filter(({ sighting }) => sighting?.verdict === 'maybe' || sighting?.verdict === 'optics');
    expect(optical.length).toBeGreaterThan(0);
    for (const evening of optical) expect(verdictCopy(evening).body).toMatch(/^Never point (binoculars|them) at the sun.*fully set/);
  });

  it('name directions and hands', () => {
    expect([0, 247.5, 270, 292, 359].map(compassPoint)).toEqual(['north', 'west-southwest', 'west', 'west-northwest', 'north']);
    expect([1, 2.9, 4, 5, 10, 15, 21, 32].map(handMeasure)).toEqual(['a finger', 'two fingers', 'two fingers', 'three fingers', 'a fist', 'a fist and a half', 'two fists', 'three fists']);
    expect([0, 90, 135, 180, 225, 359].map(litEdge)).toEqual(['up', 'to the right', 'down and to the right', 'down', 'down and to the left', 'up']);
  });

  it('point from the sunset, across north too', () => {
    const at = (moonAz: number, sunsetAz: number) => besideSunset({ moonAz, sunsetAz } as CrescentSighting);
    expect(at(240, 251)).toBe('A fist to the left of where the sun went down');
    expect(at(4, 354)).toBe('A fist to the right of where the sun went down');
    expect(at(250, 251)).toBe('Straight above where the sun went down');
  });
});

describe('fitScene', () => {
  it('keeps the moon, its way down and the sunset inside the card', () => {
    for (const [lat, lon] of [STOCKHOLM, [21.42, 39.83], [-33.93, 18.42], [6.45, 3.4]] as const) {
      const watch = crescentWatch('2027-01-25', localDate('2027-01-25', 10), lat, lon)!;
      for (const { sighting } of watch.evenings) {
        if (!sighting?.until) continue;
        const track = moonTrack(sighting, lat, lon);
        const { x, y } = fitScene(sighting, track, 340, 240);
        for (const { az, alt } of [...track, { az: sighting.sunsetAz, alt: 0 }, { az: sighting.moonAz, alt: sighting.moonAlt }]) {
          expect(x(az)).toBeGreaterThan(15);
          expect(x(az)).toBeLessThan(325);
          expect(y(alt)).toBeGreaterThan(15);
        }
      }
    }
  });
});

describe('placePlanets', () => {
  const WIDTH = 380;
  const HORIZON = 236;
  const scene = (iso: string, lat: number, lon: number) => {
    const { sighting } = crescentWatch(iso, localDate(iso, 9), lat, lon)!.evenings.find((evening) => evening.iso === iso)!;
    const fit = fitScene(sighting!, moonTrack(sighting!, lat, lon), WIDTH, HORIZON);
    const planets = placePlanets(brightPlanets(sighting!.best, lat, lon), sighting!, fit, WIDTH, HORIZON);
    return { planets, moonX: fit.x(sighting!.moonAz) };
  };

  it('writes a planet’s name on the side away from the moon', () => {
    // Jupiter stood just left of the moon, with its name across the crescent.
    const { planets, moonX } = scene('2026-07-14', 40.714, -74.006);
    const jupiter = planets.find(({ name }) => name === 'Jupiter')!;
    expect(jupiter.x).toBeLessThan(moonX - MOON_R);
    expect(jupiter.onLeft).toBe(true);
  });

  it('never writes one name over the other', () => {
    // Venus and Jupiter close together.
    const { planets } = scene('2029-09-10', 24.65, 46.767);
    expect(planets.length).toBeGreaterThan(0);
    if (planets.length === 2) {
      const [a, b] = planets;
      expect(a!.onLeft !== b!.onLeft || Math.abs(a!.y - b!.y) >= 16).toBe(true);
    }
  });
});
