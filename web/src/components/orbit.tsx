import type { CSSProperties, ReactNode } from 'react'

/**
 * The app's Progress orbit: the real moon inside one stripe that fills from 0° to 360° over the
 * month. Same proportions as the app's `orbit-drawing.tsx` (a 232-unit orbit, a 16-unit stripe,
 * a 184-unit moon) and the same reading: a groove for the whole 360°, the stripe laid with a sweep
 * from a step down at its start to the full accent at its head, and a light at the head. The moon
 * is a still, passed as `children`.
 */
export function Orbit({ degrees, className, children }: { degrees: number; className?: string; children: ReactNode }) {
  return (
    <div className={['orbit', className].filter(Boolean).join(' ')} style={{ '--angle': `${degrees}deg` } as CSSProperties}>
      <div className="orbit-glow" />
      <div className="orbit-track" />
      <div className="orbit-stripe" />
      <div className="orbit-cap orbit-cap-start" />
      <div className="orbit-head">
        <div className="orbit-cap" />
      </div>
      <div className="orbit-moon">{children}</div>
    </div>
  )
}
