import { DATE_LOCALE, localDate } from '@/lib/dates';

/** One release as `src/constants/changelog.json` holds it, newest first. The file is written by the
 *  release script, never by hand. */
export type ChangelogEntry = {
  ios: string | null;
  android: string | null;
  /** `YYYY-MM-DD`, or `YYYY-MM` where the day is not known. */
  date: string;
  notes: { 'en-US': string[] };
};

/** What the Changelog screen lists on one platform: a release that never reached it is left out. */
export function changelogFor(entries: readonly ChangelogEntry[], platform: string) {
  return entries.flatMap((entry) => {
    const version = platform === 'ios' ? entry.ios : entry.android;
    if (version === null) return [];
    const month = localDate(`${entry.date.slice(0, 7)}-01`).toLocaleDateString(DATE_LOCALE, {
      month: 'long',
      year: 'numeric',
    });
    return [{ version, month, notes: entry.notes['en-US'] }];
  });
}
