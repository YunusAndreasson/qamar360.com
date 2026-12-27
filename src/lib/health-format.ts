/** The Health tab's words for its figures. Every comparison is a plain statement of more or less:
 *  none of them says which is better. */
import { DATE_LOCALE } from '@/lib/dates';

const MINUTE_MS = 60_000;

export function formatHours(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS);
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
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
  const words = size < 60 ? `${size} min` : `${Math.floor(size / 60)} h ${String(size % 60).padStart(2, '0')}`;
  return `${words} ${minutes > 0 ? 'more' : 'less'} than ${before}`;
}

export function stepsThanLast(now: number, last: number | null, before: Before = 'last month'): string | undefined {
  if (last === null) return undefined;
  const steps = Math.round((now - last) / 100) * 100;
  if (steps === 0) return `About the same as ${before}`;
  return `${formatCount(Math.abs(steps))} ${steps > 0 ? 'more' : 'fewer'} than ${before}`;
}

export function heartThanLast(now: number, last: number | null, before: Before = 'last month'): string | undefined {
  if (last === null) return undefined;
  // From the rounded figures, so it can't disagree with the ones on screen.
  const beats = Math.round(now) - Math.round(last);
  if (beats === 0) return `Same as ${before}`;
  return `${Math.abs(beats)} ${beats > 0 ? 'higher' : 'lower'} than ${before}`;
}

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export const formatClock = (ms: number) => clock.format(ms);

/** Prayer times are worked out, not published, so they are given to the nearest five minutes. */
export const formatNear = (ms: number) => clock.format(Math.round(ms / (5 * MINUTE_MS)) * 5 * MINUTE_MS);

/** Minutes past midnight as a time of day. */
export function formatMinutes(minutes: number): string {
  return clock.format(new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60));
}

/** Miles where the phone's region counts in them. */
export function formatDistance(metres: number, locale = Intl.DateTimeFormat().resolvedOptions().locale): string {
  return /-(US|GB|LR|MM)\b/.test(locale) ? `${(metres / 1609.344).toFixed(1)} mi` : `${(metres / 1000).toFixed(1)} km`;
}

/** "about 7 h", "about 40 min": a wait, not a countdown. */
export function formatWait(ms: number): string {
  const minutes = Math.max(5, Math.round(ms / MINUTE_MS / 5) * 5);
  return minutes < 60 ? `about ${minutes} min` : `about ${Math.round(minutes / 60)} h`;
}
