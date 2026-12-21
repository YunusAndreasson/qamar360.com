import { useState } from 'react'

/**
 * A stack as the app's Today shows it, and it works: tap an act and it is ticked. Ported from the app
 * (`src/components/stack-card.tsx`, `act-row.tsx`, `completion-ring.tsx`) with its proportions, its
 * dark roles and its wording. The page adds each act's source under it, which the app keeps in its
 * library.
 */
export type Act = {
  name: string
  /** The act's source, short: a collection and number, or a verse. */
  source: string
}

const CHECK = 'M7.6 12.3l3 3 5.8-6.4'
const R = 10.5
const CIRC = 2 * Math.PI * R

/** The header's gauge: it fills with the acts done and, once all are, closes round a check. */
function Ring({ fraction }: { fraction: number }) {
  return (
    <svg
      className="ring"
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-started={fraction > 0 || undefined}
      data-complete={fraction === 1 || undefined}
    >
      <circle className="ring-track" cx={12} cy={12} r={R} />
      <circle
        className="ring-fill"
        cx={12}
        cy={12}
        r={R}
        strokeDasharray={`${CIRC} ${CIRC}`}
        strokeDashoffset={CIRC * (1 - fraction)}
        transform="rotate(-90 12 12)"
      />
      <path className="ring-check" d={CHECK} pathLength={1} />
    </svg>
  )
}

/** `start` is how many of the acts stand ticked before the visitor touches one. */
export function StackCard({ name, acts, start }: { name: string; acts: Act[]; start: number }) {
  const [done, setDone] = useState(() => acts.map((_, i) => i < start))
  const count = done.filter(Boolean).length
  return (
    <div className="today-card stack-card" data-complete={count === acts.length || undefined}>
      <div className="stack-head">
        <Ring fraction={count / acts.length} />
        <span className="today-row-text">
          <span className="stack-name">{name}</span>
          <span className="today-row-sub">
            {count} of {acts.length} acts done
          </span>
        </span>
      </div>
      <ul className="stack-acts">
        {acts.map((act, i) => (
          <li key={act.name}>
            <button
              type="button"
              className="today-row"
              aria-pressed={done[i]}
              data-done={done[i] || undefined}
              onClick={() => setDone((now) => now.map((d, j) => (j === i ? !d : d)))}
            >
              <svg className="tick" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx={12} cy={12} r={10} />
                {done[i] ? <path d={CHECK} /> : null}
              </svg>
              <span className="today-row-text">
                <span className="today-row-name">{act.name}</span>
                <span className="today-row-sub">{act.source}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
