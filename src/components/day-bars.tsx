import { Group, Line, Rect, rect, rrect, vec } from '@shopify/react-native-skia';

import { ScrubChart } from '@/components/scrub-chart';
import { useTheme } from '@/hooks/use-theme';
import { formatDay } from '@/lib/health-format';
import { average, type Drawn } from '@/lib/health-recent';

import type { ReactNode } from 'react';

/** The days before the ones being judged: there to compare with, not to read. */
const EARLIER = 0.4;
/** Air at each end of a period's own line, so that two of them read as two. */
const PART = 3;

/**
 * Days as bars, the ones an answer rests on lit and the ones before them dimmed. A short line across
 * each part is its average: the week's beside the month's before it, which is the change itself.
 */
export function DayBars({
  drawn,
  high,
  level,
  color,
  label,
  title,
  what,
  note,
  from,
  to,
  read,
}: {
  drawn: Drawn;
  /** The top of the graph, unless a day goes over it. */
  high: number;
  /** What is enough. */
  level?: { at: number; label: string };
  color: string;
  label: string;
  title: ReactNode;
  what?: string;
  note: string;
  from: string;
  to: string;
  read: (value: number) => string;
}) {
  const theme = useTheme();
  const { dates, values, judged } = drawn;
  const first = values.length - judged;
  const before = average(values.slice(0, first));
  const now = average(values.slice(first));
  const parts = [
    { start: 0, end: first, at: before, ink: theme.textSecondary },
    { start: first, end: values.length, at: now, ink: theme.text },
  ];
  // Two parts are told apart by their figures. One is in the figure over the graph already.
  const split = before !== null && now !== null;
  return (
    <ScrubChart
      count={values.length}
      judged={judged}
      weeks
      high={Math.max(high, ...values.map((value) => value ?? 0))}
      levels={level ? [{ ...level, line: true }] : []}
      color={color}
      label={label}
      title={title}
      what={what}
      note={note}
      from={from}
      fromWhat={split ? `Average ${read(before)}` : undefined}
      to={to}
      toWhat={split ? `Average ${read(now)}` : undefined}
      read={(index) => ({ when: formatDay(dates[index]!), what: values[index] ? read(values[index]) : 'Nothing recorded' })}>
      {({ x, y, bottom, column, focused }) => {
        const bar = Math.min(7, column * 0.62);
        return (
          <>
            {values.map((value, index) => {
              if (!value) return null;
              const left = x(index) - bar / 2;
              const lit = focused === null ? index >= first : index === focused;
              return (
                // Rounded at the data's end only: the foot runs past the baseline and is cut there.
                <Group key={dates[index]} opacity={lit ? 1 : EARLIER} clip={rrect(rect(left, y(value), bar, bottom - y(value) + 4), 2.5, 2.5)}>
                  <Rect x={left} y={y(value)} width={bar} height={bottom - y(value)} color={color} />
                </Group>
              );
            })}
            {parts.map(({ start, end, at, ink }) =>
              at === null || focused !== null ? null : (
                // Its own clear edge, or it is lost on bars of nearly its ink.
                <Group key={end}>
                  <Line p1={vec(start * column + PART, y(at))} p2={vec(end * column - PART, y(at))} color={theme.background} strokeWidth={4.5} />
                  <Line p1={vec(start * column + PART, y(at))} p2={vec(end * column - PART, y(at))} color={ink} strokeWidth={1.5} />
                </Group>
              ),
            )}
          </>
        );
      }}
    </ScrubChart>
  );
}
