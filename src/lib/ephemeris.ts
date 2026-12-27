/**
 * The sun, cheaply.
 *
 * `astronomy-engine` is the reference ({@link sky.ts}, {@link sun.ts}), and it is far too slow for
 * a picture that needs the sun's altitude at a few thousand instants: a Hijri month sampled every
 * ten minutes. This is the Astronomical Almanac's low-precision series instead, good to a few
 * hundredths of a degree, which is a fraction of a pixel and a fraction of a minute at sunset.
 * `ephemeris.test.ts` holds it to the engine.
 *
 * Instants are epoch milliseconds throughout: this runs in a loop, and a `Date` per sample is most
 * of its cost.
 */
const DEG = Math.PI / 180;
const J2000 = Date.UTC(2000, 0, 1, 12);
const DAY_MS = 86_400_000;

const sin = (deg: number) => Math.sin(deg * DEG);
const cos = (deg: number) => Math.cos(deg * DEG);

export type Place = { lat: number; lon: number };

/** An angle in degrees brought into −180…180. */
function signed(deg: number): number {
  const turned = ((deg % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
}

/** The sun's hour angle (degrees past the meridian, −180…180) and the sine of its declination. */
export function sunHourAngle(ms: number, lonDeg: number): { h: number; sinDec: number } {
  const days = (ms - J2000) / DAY_MS;
  const anomaly = 357.529 + 0.98560028 * days;
  const longitude = 280.459 + 0.98564736 * days + 1.915 * sin(anomaly) + 0.02 * sin(2 * anomaly);
  const tilt = 23.439 - 0.0000004 * days;
  const rightAscension = Math.atan2(sin(longitude) * cos(tilt), cos(longitude)) / DEG;
  const sidereal = 280.46062 + 360.98564737 * days + lonDeg;
  return { h: signed(sidereal - rightAscension), sinDec: sin(tilt) * sin(longitude) };
}

/** The sun's altitude in degrees, without refraction. */
export function sunAltitude(ms: number, place: Place): number {
  const { h, sinDec } = sunHourAngle(ms, place.lon);
  const cosDec = Math.sqrt(1 - sinDec * sinDec);
  return Math.asin(sinDec * sin(place.lat) + cosDec * cos(place.lat) * cos(h)) / DEG;
}
