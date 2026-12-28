const smooth = (from: number, to: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/**
 * The page is one night, Maghrib at the top and Fajr at the foot. From how far down the page the
 * visitor is (0–1): the dusk's last light low on the screen, gone once the opening has been read;
 * the dawn's first light rising over the last screens; and the stars, which fade a little as the
 * dawn comes, as they do before Fajr.
 */
export function nightLight(progress: number): { dusk: number; dawn: number; stars: number } {
  const dusk = 1 - smooth(0.015, 0.09, progress)
  const dawn = smooth(0.86, 0.99, progress)
  return { dusk, dawn, stars: 1 - 0.35 * dawn }
}
