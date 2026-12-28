import { mixHex } from '@/lib/color';
import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import { sunHorizontal } from '@/lib/sky';
import { starVisibility } from '@/lib/sun';

type Place = { lat: number; lon: number };
type Gradient = [string, string];
const night: Gradient = ['#03050A', '#080E19'];
const dawn: Gradient = ['#0B1426', '#203550'];
const dusk: Gradient = ['#101729', '#232C43'];
const day: Gradient = ['#10233D', '#193859'];
function blend(a: Gradient, b: Gradient): Gradient {
  return [mixHex(a[0], b[0], 0.5), mixHex(a[1], b[1], 0.5)];
}

// Seven reusable exposures. Both halves of the day share the deep blue hour.
export const skies = {
  night: { colors: night, altitude: -18 },
  blue: { colors: blend(night, blend(dawn, dusk)), altitude: -9 },
  dawn: { colors: dawn, altitude: -4 },
  morning: { colors: blend(dawn, day), altitude: 3 },
  day: { colors: day, altitude: 12 },
  evening: { colors: blend(dusk, day), altitude: 3 },
  dusk: { colors: dusk, altitude: -4 },
};
export type Sky = keyof typeof skies;

export function skyAt(date: Date, place: Place): Sky {
  const { alt, az } = sunHorizontal(date, place.lat, place.lon);
  if (alt < -12) return 'night';
  if (alt < -6) return 'blue';
  if (alt < 0) return az < 180 ? 'dawn' : 'dusk';
  if (alt < 7) return az < 180 ? 'morning' : 'evening';
  return 'day';
}

// Fixed points in a 320-high image. Frame the moon without crossing the other cards' captions.
export function skyStars(sky: Sky, wide: boolean) {
  const points = [
    [24, 78, 1.7], [47, 42, 1], [91, 23, 1.3], [181, 30, 0.9], [247, 49, 1.6],
    [290, 98, 1.1], [276, 150, 1.4], [46, 143, 1], [29, 185, 1.3], [261, 19, 0.9],
    [64, 112, 0.8], [136, 13, 1], [303, 175, 0.8], [218, 66, 0.9],
  ] as const;
  const lower = [
    [35, 241, 1.2], [63, 284, 1.6], [114, 302, 0.9], [204, 292, 1.1],
    [273, 273, 1.4], [295, 222, 1], [238, 307, 0.8],
  ] as const;
  const extra = [
    [28, 252, 1.5], [90, 289, 1], [199, 278, 1.2], [257, 241, 1.6],
    [306, 294, 1], [397, 24, 1.3], [514, 18, 1], [588, 34, 1.6],
    [614, 258, 1.2], [543, 298, 1], [411, 291, 1.5],
  ] as const;
  return [...points, ...(wide ? extra : lower)].map(([x, y, r]) => {
    const tier = r >= 1.5 ? 'bright' : r >= 1.1 ? 'mid' : 'faint';
    const opacity = starVisibility(tier, skies[sky].altitude, 'literal') * r * 0.4;
    return { x, y, r, opacity };
  }).filter(star => star.opacity > 0);
}

type Change = { date: Date; sky: Sky };
let cached: { key: string; changes: Change[] } | undefined;

// Sample once per local week of widget entries, not once per habit edit.
// Step in elapsed minutes so both sides of daylight-saving changes remain ordered.
export function skySchedule(now: Date, place: Place): Change[] {
  const start = todayLocalISO(now);
  const end = localDate(addDaysISO(start, 7));
  const key = [localDate(start).getTime(), end.getTime(), place.lat, place.lon].join('/');
  if (cached?.key !== key) {
    const changes: Change[] = [];
    for (let t = localDate(start).getTime(); t < end.getTime(); t += 15 * 60000) {
      const date = new Date(t);
      const sky = skyAt(date, place);
      if (changes.at(-1)?.sky !== sky) changes.push({ date, sky });
    }
    cached = { key, changes };
  }
  const first = { date: now, sky: skyAt(now, place) };
  const future = cached.changes.filter(change => change.date > now);
  if (future[0]?.sky === first.sky) future.shift();
  return [first, ...future];
}
