/**
 * The Islamic day as instants: Maghrib, the last third, Fajr, sunrise, midday, Maghrib again.
 *
 * Day `D` is the civil date its dawn falls on, which is how `habit_completions.completed_at` is
 * stored, so a deed ticked on `D` belongs to `D`'s column. It opens at the sunset before, because
 * the night comes first.
 *
 * Everything hangs off the sun's transit nearest the device's own noon on that date. Searching from
 * local midnight instead breaks for a home city in another time zone, and near the poles, where dawn
 * can fall before midnight.
 */
import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import { sunHourAngle, type Place } from '@/lib/ephemeris';

const HOUR_MS = 3_600_000;
/** Refraction and the sun's own radius: the altitude its upper edge disappears at. */
const HORIZON = -0.833;
/** Above this the summer twilight can last all night, and the sun never reaches the dawn's angle. */
const HIGH_LATITUDE = 48;
/** Where the sun does not rise or set at all, the Muslim World League's fiqh council reads the day
 *  at this latitude on the same meridian. */
const POLAR_STAND_IN = 45;

/** How far below the horizon the sun is at true dawn, by the body that teaches it. */
export const FAJR_ANGLES = [15, 18, 18.5, 19.5] as const;
export type FajrAngle = (typeof FAJR_ANGLES)[number];

export type IslamicDay = {
  /** The civil date this day's dawn falls on. */
  date: string;
  /** The sunset that opened it. */
  start: number;
  /** Where the last third of the night (Maghrib to Fajr) begins. */
  lastThird: number;
  fajr: number;
  sunrise: number;
  midday: number;
  /** The sunset that closes it. */
  end: number;
  /** The dawn is a convention here, not an observation: the sun never reaches the angle. */
  estimated: boolean;
};

const sin = (deg: number) => Math.sin((deg * Math.PI) / 180);

/** The sun's highest moment nearest to `near`. */
function transit(near: number, lon: number): number {
  let t = near;
  for (let i = 0; i < 3; i++) t -= (sunHourAngle(t, lon).h / 15) * HOUR_MS;
  return t;
}

/** When the sun stands at `altitude`, before (`side` −1) or after (1) a transit. `null`: it never does. */
function crossing(noon: number, altitude: number, side: -1 | 1, place: Place): number | null {
  let t = noon + side * 6 * HOUR_MS;
  for (let i = 0; i < 5; i++) {
    const { sinDec } = sunHourAngle(t, place.lon);
    const cosDec = Math.sqrt(1 - sinDec * sinDec);
    const cosH = (sin(altitude) - sinDec * sin(place.lat)) / (cosDec * Math.cos((place.lat * Math.PI) / 180));
    if (cosH < -1 || cosH > 1) return null;
    const wanted = (Math.acos(cosH) * 180) / Math.PI;
    // Measured from this transit, not from the hour angle: that wraps at midnight, and a
    // high-latitude dawn sits right beside the wrap.
    const { h } = sunHourAngle(t, place.lon);
    const fromNoon = side > 0 ? (h + 360) % 360 : -((360 - h) % 360);
    t += ((side * wanted - fromNoon) / 15) * HOUR_MS;
  }
  return t;
}

export function islamicDay(date: string, place: Place, angle: FajrAngle = 18): IslamicDay {
  const midday = transit(localDate(date, 12).getTime(), place.lon);
  const before = transit(midday - 24 * HOUR_MS, place.lon);
  let at = place;
  let start = crossing(before, HORIZON, 1, at);
  let sunrise = crossing(midday, HORIZON, -1, at);
  let end = crossing(midday, HORIZON, 1, at);
  let estimated = false;
  if (start === null || sunrise === null || end === null) {
    at = { lat: Math.sign(place.lat) * POLAR_STAND_IN, lon: place.lon };
    start = crossing(before, HORIZON, 1, at)!;
    sunrise = crossing(midday, HORIZON, -1, at)!;
    end = crossing(midday, HORIZON, 1, at)!;
    estimated = true;
  }
  // The angle-based rule: a dawn at 18° may open no more than 18/60 of the night before sunrise. It
  // never touches a winter night, it meets the true dawn without a step in spring and autumn, and at
  // midsummer it lands within minutes of the council's own ruling, which borrows the share of the
  // night that latitude 45° gives (`ephemeris.test.ts` measures all three).
  const earliest = sunrise - ((sunrise - start) * angle) / 60;
  let fajr = crossing(midday, -angle, -1, at);
  if (fajr === null || (Math.abs(at.lat) > HIGH_LATITUDE && fajr < earliest)) {
    fajr = earliest;
    estimated = true;
  }
  return { date, start, lastThird: start + ((fajr - start) * 2) / 3, fajr, sunrise, midday, end, estimated };
}

/** The Islamic day `now` falls in, which after Maghrib is tomorrow's. */
export function islamicToday(now: number, place: Place, angle?: FajrAngle): IslamicDay {
  const civil = islamicDay(todayLocalISO(new Date(now)), place, angle);
  return now < civil.end ? civil : islamicDay(addDaysISO(civil.date, 1), place, angle);
}
