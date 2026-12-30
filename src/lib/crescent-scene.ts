/**
 * The geometry of the drawing: one evening's western sky fitted to a card.
 *
 * True to scale in angle, so what is a fist apart outside is a fist apart here, except the moon, which
 * at its real half degree would be a dot of four points. Pure, so the fit has a test.
 */
import type { CrescentSighting } from '@/lib/crescent';
import { moonHorizontal, type Horizontal } from '@/lib/sky';

/** The least sky shown above the horizon, in degrees: a low moon must look low. */
const MIN_HEIGHT = 15;
/** Air above the moon's highest point, and beside whatever stands furthest out. */
const MARGIN = 5;
const TRACK_STEPS = 8;
/** The drawn moon's radius, in points. */
export const MOON_R = 15;
/** Room for "Jupiter" or "70°" beside a mark, and half the height of such a line. */
const NAME_WIDTH = 42;
const HEIGHT_WIDTH = 28;
const LINE_HALF = 8;
/** From a mark to its words. */
export const WORD_GAP = 8;

/** The moon's way down from sunset to the last it can be looked for. */
export function moonTrack({ sunset, until }: CrescentSighting, lat: number, lon: number): Horizontal[] {
  if (!until) return [];
  const span = until.getTime() - sunset.getTime();
  return Array.from({ length: TRACK_STEPS + 1 }, (_, i) =>
    moonHorizontal(new Date(sunset.getTime() + (span * i) / TRACK_STEPS), lat, lon),
  );
}

/** `az` as an offset from `from`, −180..180, so a view across north doesn't tear. */
export const azFrom = (from: number, az: number) => ((az - from + 540) % 360) - 180;

export type SceneFit = {
  /** Points per degree, the same both ways. */
  scale: number;
  x: (az: number) => number;
  y: (alt: number) => number;
  /** The azimuths at the card's edges, as offsets from the middle. */
  middle: number;
  halfWidth: number;
};

/** Fit the sunset and the moon's track into `width` points across and `horizon` points of sky. */
export function fitScene(sighting: CrescentSighting, track: readonly Horizontal[], width: number, horizon: number): SceneFit {
  const { sunsetAz, moonAz, moonAlt } = sighting;
  const offsets = [0, azFrom(sunsetAz, moonAz), ...track.map(({ az }) => azFrom(sunsetAz, az))];
  const left = Math.min(...offsets);
  const right = Math.max(...offsets);
  const height = Math.max(MIN_HEIGHT, moonAlt + MARGIN, ...track.map(({ alt }) => alt + MARGIN));
  const scale = Math.min(horizon / height, width / (right - left + 2 * MARGIN));
  const middle = (((sunsetAz + (left + right) / 2) % 360) + 360) % 360;
  return {
    scale,
    middle,
    halfWidth: width / 2 / scale,
    x: (az) => width / 2 + azFrom(middle, az) * scale,
    y: (alt) => horizon - alt * scale,
  };
}

/** Where the moon's height is written, or `null` when it stands too low for a line under it. */
export function heightMark({ moonAz, moonAlt, sunsetAz }: CrescentSighting, { scale, x, y }: SceneFit, width: number, horizon: number) {
  if (moonAlt * scale <= MOON_R * 2) return null;
  const mx = x(moonAz);
  const top = y(moonAlt) + MOON_R + 6;
  // On the side away from the sun's mark, where nothing else stands.
  return { top, middle: (top + horizon) / 2, onLeft: mx < x(sunsetAz) || mx > width - 70 };
}

type Box = { left: number; right: number; top: number; bottom: number };
const meet = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const beside = (x: number, y: number, room: number, onLeft: boolean): Box => ({
  left: onLeft ? x - WORD_GAP - room : x + WORD_GAP,
  right: onLeft ? x - WORD_GAP : x + WORD_GAP + room,
  top: y - LINE_HALF,
  bottom: y + LINE_HALF,
});

export type PlacedPlanet = { name: string; x: number; y: number; onLeft: boolean };

/**
 * The planets that can be drawn with their name clear of the moon, its height and each other. One whose
 * name fits on neither side is left out: a point without a name is one more thing to take for the moon.
 */
export function placePlanets(
  planets: readonly { name: string; alt: number; az: number }[],
  sighting: CrescentSighting,
  fit: SceneFit,
  width: number,
  horizon: number,
): PlacedPlanet[] {
  const mx = fit.x(sighting.moonAz);
  const my = fit.y(sighting.moonAlt);
  const taken: Box[] = [{ left: mx - MOON_R - 4, right: mx + MOON_R + 4, top: my - MOON_R - 4, bottom: my + MOON_R + 4 }];
  const mark = heightMark(sighting, fit, width, horizon);
  if (mark) {
    taken.push({ left: mx - 2, right: mx + 2, top: mark.top, bottom: horizon });
    taken.push(beside(mx, mark.middle, HEIGHT_WIDTH, mark.onLeft));
  }
  const placed: PlacedPlanet[] = [];
  for (const { name, alt, az } of planets) {
    if (Math.abs(azFrom(fit.middle, az)) >= 90) continue;
    const x = fit.x(az);
    const y = fit.y(alt);
    const dot = { left: x - 4, right: x + 4, top: y - 4, bottom: y + 4 };
    if (dot.left < 8 || dot.right > width - 8 || y < 14 || taken.some((box) => meet(box, dot))) continue;
    const onLeft = [false, true].find((side) => {
      const word = beside(x, y, NAME_WIDTH, side);
      return word.left >= 8 && word.right <= width - 8 && !taken.some((box) => meet(box, word));
    });
    if (onLeft === undefined) continue;
    taken.push(dot, beside(x, y, NAME_WIDTH, onLeft));
    placed.push({ name, x, y, onLeft });
  }
  return placed;
}
