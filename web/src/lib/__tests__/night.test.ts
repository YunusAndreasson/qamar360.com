import { describe, expect, it } from 'vitest'

import { nightLight } from '../night'

describe('nightLight', () => {
  it('opens on dusk, keeps plain night between, and ends at dawn with fainter stars', () => {
    expect(nightLight(0)).toEqual({ dusk: 1, dawn: 0, stars: 1 })
    expect(nightLight(0.5)).toEqual({ dusk: 0, dawn: 0, stars: 1 })
    const end = nightLight(1)
    expect(end.dusk).toBe(0)
    expect(end.dawn).toBe(1)
    expect(end.stars).toBeCloseTo(0.65)
  })

  it('never jumps: each light moves one way through its own zone', () => {
    let last = nightLight(0)
    for (let i = 1; i <= 200; i++) {
      const now = nightLight(i / 200)
      expect(now.dusk).toBeLessThanOrEqual(last.dusk)
      expect(now.dawn).toBeGreaterThanOrEqual(last.dawn)
      // A smoothstep over 13% of the page: half a percent of scroll moves it under 6%.
      expect(Math.abs(now.dawn - last.dawn)).toBeLessThan(0.06)
      last = now
    }
  })
})
