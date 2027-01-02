import data from '#/changelog.json'

/** One version of the app and what changed in it. `date` is `YYYY-MM` or `YYYY-MM-DD`. */
type Release = { version: string; date: string; notes: string[] }

/** Newest first. Empty until the first release is written down. */
export const releases: Release[] = data

const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "December 2026": a changelog date is read as a month, with or without a day. */
export function monthOf(date: string): string {
  return month.format(new Date(`${date.slice(0, 7)}-01T00:00:00Z`))
}
