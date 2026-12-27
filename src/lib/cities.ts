import { CITIES } from '@/constants/cities';
import type { City } from '@/lib/preferences';

export type CityMatch = City & { country: string };

const LIMIT = 40;
/** Letters a diacritic can't be taken off, as people type them without it. */
const PLAIN: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe' };

/** A name as it is typed in a hurry: no capitals, no diacritics, no ʿ. */
function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036fʿʾ‘’'`]/g, '')
    .replace(/[øłđıßæœ]/g, (letter) => PLAIN[letter]!);
}

type Entry = CityMatch & { words: string; rank: number };
let index: Entry[] | null = null;

/** Built the first time somebody searches, not at launch: most people never will. */
function entries(): Entry[] {
  index ??= Object.entries(CITIES).flatMap(([country, lines]) =>
    lines.split('\n').map((line, rank) => {
      const [name, lat, lon] = line.split('|') as [string, string, string];
      return { name, lat: Number(lat), lon: Number(lon), country, words: plain(name), rank };
    }),
  );
  return index;
}

/** The cities a query could mean: names that start with it, then names with a word that does. */
export function searchCities(query: string): CityMatch[] {
  const wanted = plain(query.trim());
  if (wanted.length < 2) return [];
  const starts: Entry[] = [];
  const within: Entry[] = [];
  for (const entry of entries()) {
    const { words } = entry;
    if (words.startsWith(wanted)) starts.push(entry);
    else if ([' ', '(', '-'].some((gap) => words.includes(gap + wanted))) within.push(entry);
  }
  // The shortest name is the nearest to what was typed; of two the same, the one that is a bigger
  // place in its own country, which puts London in England before London in Ontario.
  const nearest = (a: Entry, b: Entry) => a.words.length - b.words.length || a.rank - b.rank;
  return [...starts.sort(nearest), ...within.sort(nearest)]
    .slice(0, LIMIT)
    .map(({ name, lat, lon, country }) => ({ name, lat, lon, country }));
}
