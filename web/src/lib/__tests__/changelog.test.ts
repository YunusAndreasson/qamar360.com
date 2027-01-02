/** The release script writes src/changelog.json; this holds it to the shape the page reads. */
import { describe, expect, it } from 'vitest'

import data from '../../changelog.json'
import { monthOf } from '../changelog'

const releases: { version: string; date: string; notes: string[] }[] = data

describe('changelog', () => {
  it('dates every version as YYYY-MM or YYYY-MM-DD and notes what changed', () => {
    for (const { version, date, notes } of releases) {
      expect(version).toMatch(/^\d+(\.\d+)*$/)
      expect(date).toMatch(/^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/)
      expect(notes.length).toBeGreaterThan(0)
    }
  })

  it('lists versions newest first', () => {
    const versions = releases.map((release) => release.version)
    expect(versions).toEqual([...versions].sort((a, b) => b.localeCompare(a, 'en', { numeric: true })))
    expect(new Set(versions).size).toBe(versions.length)
  })

  it('shows a date as month and year', () => {
    expect(monthOf('2026-12-31')).toBe('December 2026')
    expect(monthOf('2026-11')).toBe('November 2026')
  })
})
