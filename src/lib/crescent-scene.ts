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

/** The moon's way down from sunset to moonset. */
export function moonTrack({ sunset, moonset }: CrescentSighting, lat: number, lon: number): Horizontal[] {
  if (!moonset) return [];
  const span = moonset.getTime() - sunset.getTime();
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
