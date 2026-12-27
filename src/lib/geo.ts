/**
 * Where the sky is drawn for — the observer's location, without ever asking permission.
 *
 * A habit tracker shouldn't prompt for GPS just to render a backdrop. The device timezone
 * already places the user within a zone's spread (Intl.DateTimeFormat is available in Hermes —
 * see {@link dates.ts}), which we map to the zone's representative city via the generated
 * {@link TZ_COORDS} table. On any miss (an unknown or exotic zone) we fall back to a neutral
 * default so the sky still renders a plausible night. A city chosen in Settings comes before all of
 * it: a zone is as wide as a country, and in Mumbai the zone's own city (Kolkata) puts dawn most of
 * an hour early.
 */
import { TZ_COORDS } from '@/constants/tz-coords';
import { getPreference } from '@/lib/preferences';

export type GeoLocation = { lat: number; lon: number };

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

/** The observer's approximate location: the chosen city, else the device timezone's; {@link FALLBACK}
 *  on any miss. */
export function deviceLocation(): GeoLocation {
  const city = getPreference('city');
  if (city) return { lat: city.lat, lon: city.lon };
  const zone = deviceTimeZone();
  const coords = zone ? TZ_COORDS[zone] : undefined;
  return coords ? { lat: coords[0], lon: coords[1] } : FALLBACK;
}

/** The city the phone's time zone is named after, or `null` when the zone is one we can't place. */
export function zoneName(): string | null {
  const zone = deviceTimeZone();
  if (!zone || !TZ_COORDS[zone]) return null;
  return zone.split('/').at(-1)!.replaceAll('_', ' ');
}

/** The name of the place {@link deviceLocation} answers for, or `null` when it is only the fallback. */
export function placeName(): string | null {
  return getPreference('city')?.name ?? zoneName();
}
