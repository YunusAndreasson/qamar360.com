/**
 * The month as thirty nights hung from one dawn: the geometry behind `month-horizon.tsx`.
 *
 * Every day is a column from the sunset that opened it to the sunset that closed it, later is
 * higher, and every column is shifted so that its Fajr sits on the same line. That is the whole
 * idea: on a midnight clock a Muslim's nights slide about as the dawn moves, and a night broken for
 * prayer looks like a bad one. Here the dawn holds still and the body is seen moving around it.
 *
 * Pure numbers in, pure numbers out, so the picture can be drawn on the phone and on a desk.
 */
import { sunAltitude, type Place } from '@/lib/ephemeris';
import type { IslamicDay } from '@/lib/islamic-day';

const HOUR_MS = 3_600_000;
/** Steps are read in half-hours: fine enough to show a walk to the masjid, coarse enough to query. */
export const STEP_SLOT_MS = HOUR_MS / 2;

export type Span = { start: number; end: number };

export type HealthDay = IslamicDay & {
  /** Asleep, merged, in order. Empty means nothing was recorded, never that nobody slept. */
  sleep: Span[];
  /** The wakes inside that sleep which a ticked prayer accounts for. */
  kept: Span[];
  /** Steps per half-hour, from `start`. */
  steps: number[];
  /** The user ticked a fast on this day. */
  fasted: boolean;
};

export type HorizonLayout = {
  width: number;
  height: number;
  /** One day's width. */
  column: number;
  /** The left edge of the first day. */
  left: number;
  /** Where Fajr is, for every day. */
  horizon: number;
  /** Points per hour. The same in every month, so a winter night is longer than a summer one. */
  hour: number;
};

/** Room above the longest day and below the longest night for the light to fall away in. */
const FADE_HOURS = 0.35;

export function horizonLayout(
  days: readonly IslamicDay[],
  width: number,
  hour: number,
  gutter: { left: number; right: number },
): HorizonLayout {
  const above = Math.max(...days.map((day) => day.end - day.fajr)) / HOUR_MS;
  const below = Math.max(...days.map((day) => day.fajr - day.start)) / HOUR_MS;
  return {
    width,
    height: Math.ceil((above + below + 2 * FADE_HOURS) * hour),
    column: (width - gutter.left - gutter.right) / days.length,
    left: gutter.left,
    horizon: (above + FADE_HOURS) * hour,
    hour,
  };
}

export function yAt(layout: HorizonLayout, day: IslamicDay, ms: number): number {
  return layout.horizon - ((ms - day.fajr) / HOUR_MS) * layout.hour;
}

export function columnX(layout: HorizonLayout, index: number): number {
  return layout.left + (index + 0.5) * layout.column;
}

/** The part of a span inside a day, or `null`. */
export function clip(span: Span, day: Span): Span | null {
  const start = Math.max(span.start, day.start);
  const end = Math.min(span.end, day.end);
  return end > start ? { start, end } : null;
}

/** Sleep with the wakes a prayer accounts for closed up: the night as one piece, or as many as it was. */
export function joined(day: HealthDay): Span[] {
  const runs: Span[] = [];
  for (const span of [...day.sleep, ...day.kept].sort((a, b) => a.start - b.start)) {
    const last = runs.at(-1);
    if (last && span.start - last.end < 60_000) last.end = Math.max(last.end, span.end);
    else runs.push({ ...span });
  }
  return runs;
}

/** Fewer steps than this in a half-hour is a trip across a dark room, not being up. */
const UP_STEPS = 60;
/** A still stretch shorter than this is sitting down, not the end of the day. */
const STILL_MS = 3 * HOUR_MS;

/**
 * When the day's steps say somebody was up and about: from the first busy half-hour to the last,
 * broken only by a long still stretch or by recorded sleep. A phone knows this much without a
 * watch, so it is what draws the day for most people. A gap is "nothing recorded", never "asleep".
 */
export function upAndAbout(day: HealthDay): Span[] {
  const runs: Span[] = [];
  day.steps.forEach((steps, i) => {
    if (steps < UP_STEPS) return;
    const start = day.start + i * STEP_SLOT_MS;
    const end = Math.min(day.end, start + STEP_SLOT_MS);
    const last = runs.at(-1);
    const slept = last && day.sleep.some((span) => span.start < start && span.end > last.end);
    if (last && !slept && start - last.end < STILL_MS) last.end = end;
    else runs.push({ start, end });
  });
  return runs;
}

type RGB = readonly [number, number, number];
/** The sky's colour by the sun's altitude, morning and evening. */
export type SkyPaint = Record<'morning' | 'evening', readonly (readonly [number, RGB])[]>;

const smoothstep = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

function ramp(stops: readonly (readonly [number, RGB])[], at: number): RGB {
  let i = 0;
  while (i < stops.length - 2 && at > stops[i + 1]![0]) i++;
  const [a, from] = stops[i]!;
  const [b, to] = stops[i + 1]!;
  const t = smoothstep((at - a) / (b - a));
  return [0, 1, 2].map((c) => from[c]! + (to[c]! - from[c]!) * t) as unknown as RGB;
}

/** Ten minutes a row: a tropical dawn still gets eight of them. */
const ROWS_PER_HOUR = 6;

/**
 * The ground the month is drawn on, one pixel per day and ten minutes, to be stretched smoothly
 * over the plot. It is the sky at that instant over that place, coloured by the sun's altitude, so the
 * dawn is as wide as the dawn there is. Beyond a column's own two sunsets it fades out.
 *
 * Moonlight was drawn here too, climbing from dusk to dawn across the month. It was true and it was
 * fog: an unexplained brightness behind measured things. The month's moon is its axis instead.
 *
 * `days` carries one extra day on each side, so the picture runs to the screen's edges.
 */
export function paintGround(
  days: readonly IslamicDay[],
  layout: HorizonLayout,
  place: Place,
  paint: SkyPaint,
): { pixels: Uint8Array; columns: number; rows: number } {
  const columns = days.length;
  const rows = Math.ceil((layout.height / layout.hour) * ROWS_PER_HOUR);
  const pixels = new Uint8Array(columns * rows * 4);
  for (let c = 0; c < columns; c++) {
    const day = days[c]!;
    for (let r = 0; r < rows; r++) {
      const y = ((r + 0.5) / rows) * layout.height;
      const ms = day.fajr + ((layout.horizon - y) / layout.hour) * HOUR_MS;
      // Past its own two sunsets a column only fades, in the colour of the sunset: carrying on into
      // the next night's dark drew a rim along the top of the month.
      const sun = sunAltitude(Math.min(day.end, Math.max(day.start, ms)), place);
      // The same altitude is a different colour at dusk and at dawn, so the two are blended through
      // midnight and midday. A northern summer night never gets dark enough to hide a seam.
      const dawnward = smoothstep((ms - day.midday) / HOUR_MS / 4 + 3.5) * (1 - smoothstep((ms - day.midday) / HOUR_MS / 4 + 0.5));
      const dusk = ramp(paint.evening, sun);
      const dawn = ramp(paint.morning, sun);
      const base = [0, 1, 2].map((k) => dusk[k]! + (dawn[k]! - dusk[k]!) * dawnward);
      const outside = Math.max(day.start - ms, ms - day.end, 0) / HOUR_MS;
      const alpha = 1 - smoothstep(outside / FADE_HOURS);
      const at = (r * columns + c) * 4;
      for (let k = 0; k < 3; k++) {
        // Premultiplied, so the stretch between an opaque pixel and a clear one stays clean.
        pixels[at + k] = Math.round(base[k]! * alpha);
      }
      pixels[at + 3] = Math.round(alpha * 255);
    }
  }
  return { pixels, columns, rows };
}

/**
 * Lines of text wanted at `ys`, moved no further than it takes to stand `gap` apart. Ones that
 * collide share the shift around the middle of where they all wanted to be, in their own order.
 */
export function spread(ys: readonly number[], gap: number): number[] {
  const order = ys.map((_, index) => index).sort((a, b) => ys[a]! - ys[b]!);
  // Each run is packed at `gap`, and `top` is where its first line stands.
  const runs: { top: number; members: number[] }[] = [];
  for (const index of order) {
    let run = { top: ys[index]!, members: [index] };
    for (let above = runs.at(-1); above && run.top < above.top + above.members.length * gap; above = runs.at(-1)) {
      runs.pop();
      const members = [...above.members, ...run.members];
      const wanted = members.reduce((sum, member, place) => sum + ys[member]! - place * gap, 0);
      run = { top: wanted / members.length, members };
    }
    runs.push(run);
  }
  const out = [...ys];
  for (const { top, members } of runs) members.forEach((member, place) => (out[member] = top + place * gap));
  return out;
}
