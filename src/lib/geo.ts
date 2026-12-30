/**
 * Where the sky is drawn for — the observer's location, without ever asking permission.
 *
 * A habit tracker shouldn't prompt for GPS just to render a backdrop. The device timezone
 * already places the user within a zone's spread (Intl.DateTimeFormat is available in Hermes —
 * see {@link dates.ts}), which we map to the zone's representative city via the generated
 * {@link TZ_COORDS} table. On any miss (an unknown or exotic zone) we fall back to a neutral
 * default so the sky still renders a plausible night. A future "set your city" preference can
 * override this at the call site.
 */
import { TZ_COORDS } from '@/constants/tz-coords';

type GeoLocation = { lat: number; lon: number };

/** Fallback when the timezone is unknown or unmapped — Mecca: a fitting default for this app,
 *  and a mid-northern latitude that reads as a real night sky rather than the equator's. */
const FALLBACK: GeoLocation = { lat: 21.42, lon: 39.83 };

/** The device's IANA timezone, or null when the runtime can't report one. */
function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** The regions whose zones are named after a place in them; the rest are old names for a country. */
const REGIONS = /^(Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)\//;
/** Old Australian zone names that are a state, not a town. */
const STATES = /\/(ACT|LHI|NSW|North|Queensland|South|Tasmania|Victoria|West|Yancowinna)$/;

/** Zones renamed after their city was: a phone can still report the old name. */
const RENAMED: Record<string, string> = {
  Calcutta: 'Kolkata',
  Dacca: 'Dhaka',
  Godthab: 'Nuuk',
  Katmandu: 'Kathmandu',
  Kiev: 'Kyiv',
  Rangoon: 'Yangon',
  Saigon: 'Ho Chi Minh',
};

/** The place a zone is named after ("America/Argentina/Buenos_Aires" → "Buenos Aires"), or `null`. */
export function zoneCity(zone: string): string | null {
  if (!REGIONS.test(zone) || STATES.test(zone)) return null;
  const city = zone.slice(zone.lastIndexOf('/') + 1).replaceAll('_', ' ');
  return RENAMED[city] ?? city;
}

/** {@link deviceLocation} with its name, for a screen that says where its figures are for: `city` is
 *  `null` when the zone isn't named after one, `known` false when it is the fallback. */
export function devicePlace(): GeoLocation & { city: string | null; known: boolean } {
  const zone = deviceTimeZone();
  const coords = zone ? TZ_COORDS[zone] : undefined;
  if (!zone || !coords) return { ...FALLBACK, city: 'Mecca', known: false };
  return { lat: coords[0], lon: coords[1], city: zoneCity(zone), known: true };
}

/** The observer's approximate location from the device timezone; {@link FALLBACK} on any miss. */
export function deviceLocation(): GeoLocation {
  const { lat, lon } = devicePlace();
  return { lat, lon };
}
