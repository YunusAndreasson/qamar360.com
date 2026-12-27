// City list generator: where the sun is worked out for, when the time zone isn't near enough.
//
// The time zone already places the sky without asking for a location (gen-tz-coords.mjs), but a zone
// is as wide as a country: Mumbai's names Kolkata, and dawn is most of an hour out. Choosing a city
// from a list fixes that and still asks the phone for nothing.
//
// Source: GeoNames cities15000 (CC BY 4.0, credited in NOTICE.md), cut to places of 50,000 people
// and every capital. A smaller town's neighbour is within a minute or two of its sun.
//
// Emits src/constants/cities.ts (checked in), consumed by src/lib/cities.ts. One string a country,
// largest first, because eleven thousand objects would be built at launch and a string isn't.
//
// Run:  node scripts/gen-cities.mjs <cities15000.txt>
//       from https://download.geonames.org/export/dump/cities15000.zip

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEAST = 50_000;
/** Sections of a city, and places that are gone. */
const NOT_A_CITY = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW']);
/** The app's own spellings, with the other name people may type. */
const NAMES = { Makkah: 'Makkah (Mecca)', Madinah: 'Madinah (Medina)', Jerusalem: 'Jerusalem (al-Quds)' };
/** Named without a country: which one is not for a list of cities to say. */
const NO_COUNTRY = new Set(['Jerusalem']);
const COUNTRY_NAMES = { PS: 'Palestine' };

const source = process.argv[2];
if (!source) {
  console.error('✗ usage: node scripts/gen-cities.mjs <cities15000.txt>');
  process.exit(1);
}

/** What the app's face can draw (build-fonts.py), and the two marks it has no loose glyph for, which
 *  the font contract holds it to. A name outside that is written in plain letters. */
const DRAWN = /^[\u0020-\u024f\u02b9-\u02bf\u0300-\u036f\u1e00-\u1eff\u2000-\u206f]*$/;
const UNDRAWN_MARKS = /[\u030b\u0331]/;
const drawn = (name) => DRAWN.test(name) && !UNDRAWN_MARKS.test(name.normalize('NFD'));

const countries = new Map();
for (const line of readFileSync(source, 'utf8').split('\n')) {
  const f = line.split('\t');
  if (f.length < 15 || NOT_A_CITY.has(f[7])) continue;
  const people = Number(f[14]);
  if (people < LEAST && f[7] !== 'PPLC') continue;
  const cc = NO_COUNTRY.has(f[1]) ? '' : f[8];
  const name = NAMES[f[1]] ?? (drawn(f[1]) ? f[1] : f[2]).replaceAll('|', ' ');
  if (!countries.has(cc)) countries.set(cc, []);
  countries.get(cc).push({ name, people, at: `${Number(f[4]).toFixed(2)}|${Number(f[5]).toFixed(2)}` });
}

const regions = new Intl.DisplayNames(['en'], { type: 'region' });
const rows = [...countries]
  .map(([cc, cities]) => ({
    country: cc && (COUNTRY_NAMES[cc] ?? regions.of(cc)),
    cities: cities.sort((a, b) => b.people - a.people).map((c) => `${c.name}|${c.at}`).join('\n'),
  }))
  .sort((a, b) => a.country.localeCompare(b.country, 'en'));

const total = rows.reduce((sum, row) => sum + row.cities.split('\n').length, 0);
writeFileSync(
  join(root, 'src/constants/cities.ts'),
  `// GENERATED — do not hand-edit. Run \`node scripts/gen-cities.mjs\` (its header says from what).
//
// ${total} cities of 50,000 people or more, and every capital. City data from GeoNames
// (geonames.org), CC BY 4.0. Country → "name|latitude|longitude" lines, largest first.

export const CITIES: Record<string, string> = {
${rows.map((row) => `  ${JSON.stringify(row.country)}: ${JSON.stringify(row.cities)},`).join('\n')}
};
`,
);
console.log(`✓ ${total} cities in ${rows.length} countries`);
