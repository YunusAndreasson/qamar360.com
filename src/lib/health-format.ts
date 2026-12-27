/** The Health tab's words for its figures. Every comparison is a plain statement of more or less:
 *  none of them says which is better. */
import { DATE_LOCALE, hijriParts, localDate } from '@/lib/dates';

const MINUTE_MS = 60_000;

export function formatHours(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS);
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
}

/** The same, for a screen reader. */
export function spokenHours(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS);
  return `${Math.floor(minutes / 60)} hours ${minutes % 60} minutes`;
}

export const formatCount = (value: number) => Math.round(value).toLocaleString(DATE_LOCALE);

/** What a month is set beside: "last month" only means that from the running one. */
export type Before = 'last month' | 'the month before';

export function sleepThanLast(now: number, last: number | null, before: Before = 'last month'): string | undefined {
  if (last === null) return undefined;
  const minutes = Math.round((now - last) / MINUTE_MS / 5) * 5;
  if (minutes === 0) return `About the same as ${before}`;
  const size = Math.abs(minutes);
  const words = size < 60 ? `${size} min` : formatHours(size * MINUTE_MS);
  return `${words} ${minutes > 0 ? 'more' : 'less'} than ${before}`;
}

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export const formatClock = (ms: number) => clock.format(ms);

/** Prayer times are worked out, not published, so they are given to the nearest five minutes. */
export const formatNear = (ms: number) => clock.format(Math.round(ms / (5 * MINUTE_MS)) * 5 * MINUTE_MS);

/** Minutes past midnight as a time of day. */
export function formatMinutes(minutes: number): string {
  return clock.format(new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60));
}

const phoneLocale = () => Intl.DateTimeFormat().resolvedOptions().locale;
const inMiles = (locale: string) => /-(US|GB|LR|MM)\b/.test(locale);

/** Miles where the phone's region counts in them. */
export function formatDistance(metres: number, locale = phoneLocale()): string {
  return inMiles(locale) ? `${(metres / 1609.344).toFixed(1)} mi` : `${(metres / 1000).toFixed(1)} km`;
}

/** "about 7 h", "about 40 min": a wait, not a countdown. */
export function formatWait(ms: number): string {
  const minutes = Math.max(5, Math.round(ms / MINUTE_MS / 5) * 5);
  return minutes < 60 ? `about ${minutes} min` : `about ${Math.round(minutes / 60)} h`;
}

/** Metres a second, as the speed a road sign would give. */
export function formatSpeed(metres: number, locale = phoneLocale()): string {
  return inMiles(locale) ? `${(metres * 2.23694).toFixed(1)} mph` : `${(metres * 3.6).toFixed(1)} km/h`;
}

/** Pounds where the phone's region weighs in them. */
export function formatWeight(kilograms: number, locale = phoneLocale()): string {
  return /-(US|LR|MM)\b/.test(locale) ? `${(kilograms * 2.20462).toFixed(1)} lb` : `${kilograms.toFixed(1)} kg`;
}

/** A change in temperature, with its sign. */
export function formatDegrees(change: number, locale = phoneLocale()): string {
  const fahrenheit = /-(US|LR|MM)\b/.test(locale);
  const size = Math.abs(fahrenheit ? change * 1.8 : change).toFixed(1);
  return `${size === '0.0' ? '' : change > 0 ? '+' : '−'}${size} °${fahrenheit ? 'F' : 'C'}`;
}

/** A Hijri day and its weekday, or the civil one on a phone with no Hijri calendar. */
export function formatDay(iso: string): string {
  const weekday = localDate(iso).toLocaleDateString(DATE_LOCALE, { weekday: 'long' });
  const hijri = hijriParts(iso);
  return hijri ? `${weekday} ${hijri.day} ${hijri.monthName}` : localDate(iso).toLocaleDateString(DATE_LOCALE, { weekday: 'long', month: 'long', day: 'numeric' });
}
