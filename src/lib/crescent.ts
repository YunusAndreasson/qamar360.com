/**
 * Where the young moon will be, and whether an eye can find it.
 *
 * Everything else in the app reads its moon off the Hijri calendar ({@link lunar-phase.ts}). This is
 * the one place that asks the sky instead: for one evening at one place it works out sunset, moonset,
 * the best moment between them, where the moon stands then, and Odeh's verdict on whether it can be
 * seen. The positions are `astronomy-engine`'s, seen from the ground (the moon is near enough that
 * where you stand moves it by up to a degree, which is a third of a young crescent's height).
 *
 * It says where the moon is. It never says when a month begins.
 *
 * The criterion: M. Sh. Odeh, "New Criterion for Lunar Crescent Visibility", Experimental Astronomy
 * 18 (2004), 39–64, fitted to 737 recorded attempts. It assumes a clear sky and a low horizon.
 *
 * Pure and explicit about instant and place, like {@link sun.ts} and {@link sky.ts}.
 * `crescent.test.ts` holds it to positions computed with another library from JPL's ephemeris.
 */
import {
  AngleBetween,
  Body,
  Equator,
  Horizon,
  KM_PER_AU,
  Observer,
  SearchMoonPhase,
  SearchRiseSet,
} from 'astronomy-engine';

const DEG = Math.PI / 180;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
const MOON_RADIUS_KM = 1737.4;
/** How far the air lifts what stands on the horizon, in degrees: the almanacs' 34′. */
const HORIZON_REFRACTION = 34 / 60;

/**
 * What can be hoped for, in order of hope.
 *
 *  - `eye`: Odeh's zone A, easily seen with the naked eye.
 *  - `maybe`: zone B, found with binoculars, and with the naked eye if the air is very clear.
 *  - `optics`: zone C, only with binoculars or a telescope.
 *  - `none`: zone D, or no moon to look for: not yet new, or down before the sun.
 */
export type Verdict = 'eye' | 'maybe' | 'optics' | 'none';

/** Why there is nothing to see: the new moon is still to come, the moon goes down before the sun,
 *  or it is up and too thin or too low for any instrument. */
type NothingBecause = 'before-new-moon' | 'sets-first' | 'too-thin';

export type CrescentSighting = {
  verdict: Verdict;
  /** Set exactly when `verdict` is `none`. */
  because: NothingBecause | null;
  /** The conjunction this moon is counted from. */
  newMoon: Date;
  sunset: Date;
  /** When the moon goes down that night; `null` when it is already down at sunset, or still up at sunrise. */
  moonset: Date | null;
  /** The last moment to look: moonset, or sunrise where the moon outlasts the night (north of 60° it
   *  can stay up for days). `null` when it is already down at sunset. */
  until: Date | null;
  /** Four ninths of the way from sunset to `until`, when a thin moon stands out best against the dusk
   *  (Yallop's rule, which Odeh keeps); sunset itself when there is no moon to wait for. */
  best: Date;
  /** Hours from the new moon to `best`; negative before it. */
  ageHours: number;
  /** The moon at `best`, as the eye meets it: refracted, degrees, azimuth from north through east. */
  moonAlt: number;
  moonAz: number;
  /** The sun at `best`, the same way, and where it went down. */
  sunAlt: number;
  sunAz: number;
  sunsetAz: number;
  /** Which way the lit edge faces: degrees clockwise from straight up, so 180 is a bowl. */
  litAngle: number;
  /** Lit share of the disc, 0..1. */
  illumination: number;
  /** Odeh's two quantities: how far the moon stands above the sun without air, and the crescent's
   *  width in arcminutes; and their distance above his line for optical aid. */
  arcv: number;
  width: number;
  v: number;
};

/** The widest crescent in Odeh's table. His curve is a fit and falls below nothing not far past it: it
 *  called a three-day moon setting a minute after the sun easy to see. */
const WIDEST = 0.9;

/** Odeh's V: how far a crescent `width` arcminutes wide clears the line at arc of vision `arcv`. */
export function odehV(arcv: number, width: number): number {
  const w = Math.min(width, WIDEST);
  return arcv - (7.1651 - 6.3226 * w + 0.7319 * w ** 2 - 0.1018 * w ** 3);
}

/** The verdict for a value of V, by the zones of Odeh's paper. */
export function odehVerdict(v: number): Verdict {
  if (v >= 5.65) return 'eye';
  if (v >= 2) return 'maybe';
  if (v >= -0.96) return 'optics';
  return 'none';
}

/** The last new moon found. The evenings asked about come in runs of a few days, all counted from the
 *  same one, and finding it is half the work of an evening. */
let lastNewMoon: Date | null = null;

/** The new moon nearest `date`, within half a month either way. */
function nearestNewMoon(date: Date): Date | null {
  if (lastNewMoon && Math.abs(date.getTime() - lastNewMoon.getTime()) < 14 * DAY_MS) return lastNewMoon;
  lastNewMoon = SearchMoonPhase(0, new Date(date.getTime() - 15 * DAY_MS), 30)?.date ?? null;
  return lastNewMoon;
}

/** One body from the ground: its place in the sky with and without air, and its vector from the eye. */
function seen(body: Body, date: Date, observer: Observer) {
  const eq = Equator(body, date, observer, true, true);
  const air = Horizon(date, observer, eq.ra, eq.dec, 'normal');
  const airless = Horizon(date, observer, eq.ra, eq.dec);
  return { alt: air.altitude, az: air.azimuth, airlessAlt: airless.altitude, eq };
}

/** Half the moon's breadth in arcminutes, from `au` away. */
function semidiameter(au: number): number {
  return (Math.asin(MOON_RADIUS_KM / (au * KM_PER_AU)) / DEG) * 60;
}

/** The direction from one point of the sky to another, in degrees clockwise from straight up. */
export function bearingInSky(from: { alt: number; az: number }, to: { alt: number; az: number }): number {
  const dAz = (to.az - from.az) * DEG;
  const x = Math.sin(dAz) * Math.cos(to.alt * DEG);
  const y =
    Math.sin(to.alt * DEG) * Math.cos(from.alt * DEG) -
    Math.cos(to.alt * DEG) * Math.sin(from.alt * DEG) * Math.cos(dAz);
  return (Math.atan2(x, y) / DEG + 360) % 360;
}

/**
 * The evening that follows `noon` at a place, or `null` where the sun does not set within a day of it.
 * `noon` is local noon, so that the first sunset after it is that day's own.
 */
export function crescentAfter(noon: Date, latDeg: number, lonDeg: number): CrescentSighting | null {
  const observer = new Observer(latDeg, lonDeg, 0);
  const sunset = SearchRiseSet(Body.Sun, observer, -1, noon, 1)?.date;
  if (!sunset) return null;
  const newMoon = nearestNewMoon(sunset);
  if (!newMoon) return null;

  // Up as rising and setting are reckoned: its upper edge above a horizon the air lifts by 34′.
  const atSunset = seen(Body.Moon, sunset, observer);
  const up = atSunset.airlessAlt + semidiameter(atSunset.eq.dist) / 60 > -HORIZON_REFRACTION;
  // The night ends the looking where the moon doesn't go down in it.
  const dayBreak = up ? (SearchRiseSet(Body.Sun, observer, +1, sunset, 1)?.date ?? new Date(sunset.getTime() + DAY_MS)) : null;
  const moonset = dayBreak
    ? (SearchRiseSet(Body.Moon, observer, -1, sunset, (dayBreak.getTime() - sunset.getTime()) / DAY_MS)?.date ?? null)
    : null;
  const until = moonset ?? dayBreak;
  const best = until ? new Date(sunset.getTime() + (4 / 9) * (until.getTime() - sunset.getTime())) : sunset;

  const sun = seen(Body.Sun, best, observer);
  const moon = seen(Body.Moon, best, observer);
  const elongation = AngleBetween(sun.eq.vec, moon.eq.vec);
  const width = semidiameter(moon.eq.dist) * (1 - Math.cos(elongation * DEG));
  const arcv = moon.airlessAlt - sun.airlessAlt;
  const v = odehV(arcv, width);

  const because: NothingBecause | null =
    best < newMoon ? 'before-new-moon' : !until ? 'sets-first' : odehVerdict(v) === 'none' ? 'too-thin' : null;

  return {
    verdict: because ? 'none' : odehVerdict(v),
    because,
    newMoon,
    sunset,
    moonset,
    until,
    best,
    ageHours: (best.getTime() - newMoon.getTime()) / (60 * MINUTE_MS),
    moonAlt: moon.alt,
    moonAz: moon.az,
    sunAlt: sun.alt,
    sunAz: sun.az,
    sunsetAz: seen(Body.Sun, sunset, observer).az,
    litAngle: bearingInSky({ alt: moon.airlessAlt, az: moon.az }, { alt: sun.airlessAlt, az: sun.az }),
    illumination: (1 - Math.cos(elongation * DEG)) / 2,
    arcv,
    width,
    v,
  };
}

/** The two planets bright enough at dusk to be taken for something else, when they are up. */
export function brightPlanets(date: Date, latDeg: number, lonDeg: number): { name: string; alt: number; az: number }[] {
  const observer = new Observer(latDeg, lonDeg, 0);
  return ([Body.Venus, Body.Jupiter] as const)
    .map((body) => ({ name: body, ...seen(body, date, observer) }))
    .filter((planet) => planet.alt > 1)
    .map(({ name, alt, az }) => ({ name, alt, az }));
}
