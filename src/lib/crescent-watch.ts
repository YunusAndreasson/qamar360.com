/**
 * Which evenings to go out and look, and what to say about them.
 *
 * The Sunnah looks for the moon as the 29th day closes. So a watch opens on the evening of the 29th,
 * by the calendar the app keeps (with the user's own adjustment), and runs until the first evening
 * anyone can find the moon without help. That is one to three evenings, each with its own verdict from
 * {@link crescent.ts}.
 *
 * Two promises the words keep, each with a test. They say what the sky allows, never that a month has
 * begun: that is for the reader's calendar and masjid. And they invite only to an evening with
 * something to find.
 */
import { crescentAfter, type CrescentSighting } from '@/lib/crescent';
import { addDaysISO, DATE_LOCALE, hijriMonthRange, hijriParts, localDate } from '@/lib/dates';

export type WatchEvening = {
  /** The civil day whose evening it is. */
  iso: string;
  /** `null` where the sun doesn't set that day. */
  sighting: CrescentSighting | null;
};

export type CrescentWatch = {
  /** The month the crescent would open. */
  monthName: string;
  evenings: WatchEvening[];
};

/** Past this many evenings the watch stops, seen or not: in a polar spring the young moon can stay in
 *  the glare for days. */
const MAX_EVENINGS = 4;

const watchCache = new Map<string, CrescentWatch>();

function eveningOf(iso: string, lat: number, lon: number): WatchEvening {
  return { iso, sighting: crescentAfter(localDate(iso, 12), lat, lon) };
}

/** Whether an evening has a moon to find at all. */
export const canBeSeen = (evening: WatchEvening) => !!evening.sighting && evening.sighting.verdict !== 'none';

/** The watch that closes the Hijri month containing `iso`; `null` without an Islamic calendar. */
function watchClosing(iso: string, lat: number, lon: number): CrescentWatch | null {
  const range = hijriMonthRange(iso);
  if (!range) return null;
  const day29 = addDaysISO(range.start, 28);
  const monthName = hijriParts(addDaysISO(range.end, 1))?.monthName ?? '';
  // The noon and not the date: two zones can share a place (every unnamed one is Mecca).
  const key = `${localDate(day29, 12).getTime()}|${lat},${lon}|${monthName}`;
  const hit = watchCache.get(key);
  if (hit) return hit;

  const evenings = [eveningOf(day29, lat, lon)];
  // A calendar set a day or two behind can put its 29th after the moon was first there to be seen.
  while (evenings.length < MAX_EVENINGS && evenings[0]!.sighting?.verdict === 'eye') {
    const before = eveningOf(addDaysISO(evenings[0]!.iso, -1), lat, lon);
    if (!canBeSeen(before)) break;
    evenings.unshift(before);
  }
  while (evenings.length < MAX_EVENINGS && evenings.at(-1)!.sighting?.verdict !== 'eye') {
    evenings.push(eveningOf(addDaysISO(evenings.at(-1)!.iso, 1), lat, lon));
  }
  const watch = { monthName, evenings };
  if (watchCache.size > 24) watchCache.clear();
  watchCache.set(key, watch);
  return watch;
}

/** When an evening is over: there is no more moon to look at, or the sun is down when there was none. */
function overAt({ iso, sighting }: WatchEvening): Date {
  return sighting ? (sighting.until ?? sighting.sunset) : localDate(addDaysISO(iso, 1));
}

/** The day whose evening "tonight" is: today, or yesterday while its moon is still up past midnight. */
export function tonightISO(watch: CrescentWatch, todayISO: string, now: Date): string {
  const yesterday = watch.evenings.find(({ iso }) => iso === addDaysISO(todayISO, -1));
  return yesterday && canBeSeen(yesterday) && overAt(yesterday) > now ? yesterday.iso : todayISO;
}

/** The watch that is running, or the next one to come. */
export function crescentWatch(todayISO: string, now: Date, lat: number, lon: number): CrescentWatch | null {
  const range = hijriMonthRange(todayISO);
  if (!range) return null;
  // Its evenings can run a few days into the month they open.
  const isYoung = todayISO < addDaysISO(range.start, MAX_EVENINGS);
  if (isYoung) {
    const running = watchClosing(addDaysISO(range.start, -1), lat, lon);
    if (running && overAt(running.evenings.at(-1)!) > now) return running;
  }
  const closing = watchClosing(todayISO, lat, lon);
  if (closing && overAt(closing.evenings.at(-1)!) > now) return closing;
  return watchClosing(addDaysISO(range.end, 1), lat, lon);
}

/** The evening a watch opens on: tonight if it is one of them, or else the first with something to see. */
export function openingEvening(watch: CrescentWatch, todayISO: string, now: Date): number {
  const ahead = watch.evenings.findIndex((evening) => overAt(evening) > now);
  if (ahead === -1) return watch.evenings.length - 1;
  if (watch.evenings[ahead]!.iso === todayISO) return ahead;
  const seen = watch.evenings.findIndex((evening, i) => i >= ahead && canBeSeen(evening));
  return seen === -1 ? ahead : seen;
}

/** Tonight's invitation, or `null` when there is nothing to find or the moon has gone down. */
export function crescentTonight(
  todayISO: string,
  now: Date,
  lat: number,
  lon: number,
): { monthName: string; sighting: CrescentSighting } | null {
  // The Today screen asks every minute of the month, so the calendar answers first.
  const day = hijriParts(todayISO)?.day;
  if (day === undefined || (day > MAX_EVENINGS && day < 30 - MAX_EVENINGS)) return null;
  const watch = crescentWatch(todayISO, now, lat, lon);
  if (!watch) return null;
  const tonightIs = tonightISO(watch, todayISO, now);
  const tonight = watch.evenings.find(({ iso }) => iso === tonightIs);
  if (!tonight?.sighting || !canBeSeen(tonight) || overAt(tonight) <= now) return null;
  return { monthName: watch.monthName, sighting: tonight.sighting };
}

/** A clock time with the 12 or 24 hours of the device's region, in the app's own language: in Arabic
 *  or Bengali digits it would stand in an English sentence. */
export function clockTime(date: Date): string {
  const { hour12 } = new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: 'UTC' }).resolvedOptions();
  return date.toLocaleTimeString(DATE_LOCALE, { hour: 'numeric', minute: '2-digit', hour12 });
}

/** "Sun, Feb 7", or "Feb 7" where there is no room for the weekday. */
export function eveningDate(iso: string, short = false): string {
  return localDate(iso).toLocaleDateString(DATE_LOCALE, { weekday: short ? undefined : 'short', month: 'short', day: 'numeric' });
}

const COMPASS = [
  'north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast',
  'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest',
] as const;

/** An azimuth as the nearest of the sixteen points. */
export function compassPoint(az: number): string {
  return COMPASS[Math.round((((az % 360) + 360) % 360) / 22.5) % 16]!;
}

/**
 * An angle in the sky as a hand at arm's length, which everybody has with them: a finger is about 2°,
 * three together 5°, a fist 10°. Read from the whole degree the screen prints beside it.
 */
export function handMeasure(degrees: number): string {
  if (degrees < 2.5) return 'a finger';
  if (degrees < 4.5) return 'two fingers';
  if (degrees < 7.5) return 'three fingers';
  if (degrees < 12.5) return 'a fist';
  if (degrees < 17.5) return 'a fist and a half';
  const fists = Math.round(degrees / 10);
  return `${['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][fists - 2] ?? fists} fists`;
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Where to look, from the one mark everybody can find: the spot where the sun went down. */
export function besideSunset({ moonAz, sunsetAz }: CrescentSighting): string {
  const off = ((moonAz - sunsetAz + 540) % 360) - 180;
  if (Math.abs(off) < 1.5) return 'straight above the sunset';
  return `${handMeasure(Math.abs(off))} to the ${off < 0 ? 'left' : 'right'} of the sunset`;
}

/** "Sat 10:31 PM", or "10:31 PM" when it falls on `iso` itself. */
function timeSeenFrom(date: Date, iso: string): string {
  const sameDay = date >= localDate(iso) && date < localDate(addDaysISO(iso, 1));
  return sameDay ? clockTime(date) : `${date.toLocaleDateString(DATE_LOCALE, { weekday: 'short' })} ${clockTime(date)}`;
}

/** Said wherever binoculars are: the sun is near when they come out. */
const SAFETY = 'Never point binoculars at the sun.';

/** What to expect of one evening. The title stands alone; a note only where there is a fact it lacks. */
export function verdictCopy({ iso, sighting }: WatchEvening): { title: string; note?: string } {
  if (!sighting) return { title: 'No sunset this evening' };
  switch (sighting.verdict) {
    case 'eye':
      return { title: 'Easy to see' };
    case 'maybe':
      return { title: 'Hard to see without binoculars', note: SAFETY };
    case 'optics':
      return { title: 'Only with binoculars', note: SAFETY };
    case 'none':
      break;
  }
  switch (sighting.because) {
    case 'before-new-moon':
      return { title: 'No crescent yet', note: `New moon ${timeSeenFrom(sighting.newMoon, iso)}` };
    case 'sets-first':
      return { title: 'Moon sets before the sun' };
    default:
      return { title: 'Too faint to see' };
  }
}

/** The invitation's second line: when, where, and what to bring. */
export function tonightLine({ best, moonAz, verdict }: CrescentSighting): string {
  return [clockTime(best), capital(compassPoint(moonAz)), verdict !== 'eye' && 'Binoculars'].filter(Boolean).join(' · ');
}

/** Which way the lit edge faces, for someone who can't see the drawing. */
export function litEdge(litAngle: number): string {
  const names = ['up', 'up and to the right', 'to the right', 'down and to the right', 'down', 'down and to the left', 'to the left', 'up and to the left'];
  return names[Math.round(litAngle / 45) % 8]!;
}
