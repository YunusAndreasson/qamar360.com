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

const canBeSeen = (evening: WatchEvening) => !!evening.sighting && evening.sighting.verdict !== 'none';

/** The watch that closes the Hijri month containing `iso`; `null` without an Islamic calendar. */
function watchClosing(iso: string, lat: number, lon: number): CrescentWatch | null {
  const range = hijriMonthRange(iso);
  if (!range) return null;
  const day29 = addDaysISO(range.start, 28);
  const monthName = hijriParts(addDaysISO(range.end, 1))?.monthName ?? '';
  const key = `${day29}|${lat},${lon}|${monthName}`;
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

/** When an evening is over: the moon is down, or the sun is when there was no moon. */
function overAt({ iso, sighting }: WatchEvening): Date {
  return sighting ? (sighting.moonset ?? sighting.sunset) : localDate(addDaysISO(iso, 1));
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
  if (day === undefined || (day > MAX_EVENINGS && day < 27)) return null;
  const watch = crescentWatch(todayISO, now, lat, lon);
  const tonight = watch?.evenings.find(({ iso }) => iso === todayISO);
  if (!watch || !tonight?.sighting || !canBeSeen(tonight) || overAt(tonight) <= now) return null;
  return { monthName: watch.monthName, sighting: tonight.sighting };
}

/** A clock time, in the device's own 12- or 24-hour form. */
export function clockTime(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "Sun, Feb 7". */
export function eveningDate(iso: string): string {
  return localDate(iso).toLocaleDateString(DATE_LOCALE, { weekday: 'short', month: 'short', day: 'numeric' });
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
 * three together 5°, a fist 10°.
 */
export function handMeasure(degrees: number): string {
  if (degrees < 3) return 'a finger';
  if (degrees < 7.5) return 'three fingers';
  if (degrees < 12.5) return 'a fist';
  if (degrees < 17.5) return 'a fist and a half';
  const fists = Math.round(degrees / 10);
  return `${['two', 'three', 'four'][fists - 2] ?? fists} fists`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Where to look, from the one mark everybody can find: the spot where the sun went down. */
export function besideSunset({ moonAz, sunsetAz }: CrescentSighting): string {
  const off = ((moonAz - sunsetAz + 540) % 360) - 180;
  if (Math.abs(off) < 1.5) return 'Right above where the sun went down';
  return `${capital(handMeasure(Math.abs(off)))} to the ${off < 0 ? 'left' : 'right'} of where the sun went down`;
}

/** "10:31 PM", or "10:31 PM on Mon, Feb 8" when it falls on another day than `iso`. */
function timeSeenFrom(date: Date, iso: string): string {
  const sameDay = date >= localDate(iso) && date < localDate(addDaysISO(iso, 1));
  if (sameDay) return `at ${clockTime(date)}`;
  return `on ${date.toLocaleDateString(DATE_LOCALE, { weekday: 'long' })} at ${clockTime(date)}`;
}

/** What to expect of one evening: a verdict, and the sentence that makes it usable. */
export function verdictCopy({ iso, sighting }: WatchEvening): { title: string; body: string } {
  if (!sighting) {
    return { title: 'No sunset this evening', body: 'The sun stays up or stays down all day, so there is no dusk to look in.' };
  }
  switch (sighting.verdict) {
    case 'eye':
      return { title: 'Easy to see', body: 'With a clear sky and nothing in the way of the horizon, your eyes are enough.' };
    case 'maybe':
      return {
        title: 'Hard to see',
        body: 'Find it with binoculars first. In very clear air your eyes may then manage alone. Keep binoculars away until the sun is fully down.',
      };
    case 'optics':
      return {
        title: 'Only with binoculars',
        body: 'It is too thin for the naked eye, even in clear air. Keep binoculars away until the sun is fully down.',
      };
    case 'none':
      break;
  }
  switch (sighting.because) {
    case 'before-new-moon':
      return {
        title: 'Nothing to see yet',
        body: `The new moon comes ${timeSeenFrom(sighting.newMoon, iso)}. Until then there is no crescent anywhere.`,
      };
    case 'sets-first':
      return { title: 'Nothing to see', body: 'The moon goes down before the sun does.' };
    default:
      return { title: 'Too thin to see', body: 'The moon is up after sunset, but too thin and too low, even for binoculars.' };
  }
}

/** The invitation's second line: when, and where. */
export function tonightLine(sighting: CrescentSighting): string {
  const place = `${sighting.moonAlt < 10 ? 'low ' : ''}in the ${compassPoint(sighting.moonAz)}`;
  return `${clockTime(sighting.best)}, ${place}${sighting.verdict === 'eye' ? '' : ', with binoculars'}`;
}

/** Which way the lit edge faces, for someone who can't see the drawing. */
export function litEdge(litAngle: number): string {
  const names = ['up', 'up and to the right', 'to the right', 'down and to the right', 'down', 'down and to the left', 'to the left', 'up and to the left'];
  return names[Math.round(litAngle / 45) % 8]!;
}
