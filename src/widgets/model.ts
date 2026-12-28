import { addDaysISO, dateSpan, hijriParts, localDate, shortDate, todayLocalISO } from '@/lib/dates';
import { moonAlmanac } from '@/lib/moon-almanac';
import { openUnitsOn, type MonthSummary, type StackMember } from '@/lib/progress';
import { formatDegrees } from '@/lib/progress-format';
import { displayDateISO, sunsetOn } from '@/lib/sun';

import { card, type Card } from './card';

type Location = { lat: number; lon: number };
export type Reading = {
  card: Card;
  phase?: { illumination: number; waxing: boolean };
  fraction?: number;
};

export function lunarReading(now: Date, { lat, lon }: Location): Reading {
  const iso = displayDateISO(now, lat, lon);
  const parts = hijriParts(iso);
  const moon = moonAlmanac(iso);
  const stamp = shortDate(todayLocalISO(now));
  if (!parts || !moon) return { card: card('moon', 'Moon', 'Unavailable', '', stamp) };
  return {
    card: card('moon', moon.tonight.label, `${parts.day} ${parts.monthName}`,
      'White Days · ' + dateSpan(moon.whiteDays.start, moon.whiteDays.end), stamp),
    phase: moon.tonight,
  };
}

// A civil midnight matters at high latitudes even when there is no sunset.
export function lunarTimeline(now: Date, place: Location) {
  const start = todayLocalISO(now);
  const dates = [now];
  for (let i = 0; i < 7; i++) {
    const day = addDaysISO(start, i);
    if (i) dates.push(localDate(day));
    const sunset = sunsetOn(day, place.lat, place.lon);
    if (sunset && sunset > now && todayLocalISO(sunset) === day) dates.push(sunset);
  }
  return dates.map(date => ({ date, reading: lunarReading(date, place) }));
}

export function dailyReading(
  day: string, habits: StackMember[], skipped: Set<string>, practices: number, tasks: number, openTasks: number,
): Reading {
  const total = openUnitsOn(habits, new Set(), skipped, day) + tasks;
  const left = practices + openTasks;
  const value = !total ? 'None due' : left ? `${left} left` : 'All done';
  const detail = left
    ? `${practices} practice${practices === 1 ? '' : 's'} · ${openTasks} to-do${openTasks === 1 ? '' : 's'}`
    : total ? 'Alḥamdulillāh' : 'Nothing scheduled';
  return { card: card('today', 'Today', value, detail, shortDate(day)), fraction: total ? 1 - left / total : undefined };
}

export function orbitReading(day: string, month: MonthSummary | null, hasHabits: boolean): Reading {
  const stamp = shortDate(day);
  if (!month || !hasHabits) return { card: card('orbit', 'Orbit', month ? 'No habits' : 'Unavailable', '', stamp) };
  const days = month.monthLength - month.dayOfMonth;
  return {
    card: card('orbit', month.monthName, formatDegrees(month.thisRate),
      !days ? 'Last day' : `${days} day${days === 1 ? '' : 's'} left`, stamp),
    phase: moonAlmanac(day)?.tonight,
    fraction: month.thisRate,
  };
}
