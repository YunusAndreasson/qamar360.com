import { RoundedRect, Line, vec } from '@shopify/react-native-skia';

import { DayDot } from '@/components/day-dot';
import { ScrubChart } from '@/components/scrub-chart';
import { useTheme } from '@/hooks/use-theme';
import { formatDay } from '@/lib/health-format';
import { median, type Drawn, type Signal } from '@/lib/health-recent';

import type { ReactNode } from 'react';

const EARLIER = 0.4;
/** Air at each end of a period's own line, so that two of them read as two. */
const PART = 3;
/** Beats of room above and below, where there is no usual to leave room around. */
const AIR = 8;

/** Resting heart rate, a dot a day, over the reader's usual range: the last week beside the month before. */
export function HeartDays({ drawn, usual, title, what, note }: { drawn: Drawn; usual: Signal['usual']; title: ReactNode; what?: string; note?: string }) {
  const theme = useTheme();
  const { dates, values, judged } = drawn;
  const told = values.filter((value) => value !== null);
  const { low, high } = heartRange(told, usual, AIR);
  // Whole beats, as they are written: two periods that say the same are drawn at the same height.
  const [before, week] = [values.slice(0, -judged), values.slice(-judged)].map((part) => part.filter((value) => value !== null)).map((part) => (part.length ? Math.round(median(part)) : null));
  const first = values.length - judged;
  const say = (value: number | null | undefined) => (value == null ? undefined : `${Math.round(value)} bpm`);
  return (
    <ScrubChart
      count={values.length}
      judged={judged}
      weeks
      low={low}
      high={high}
      levels={
        usual
          ? [
              { at: usual.high, label: String(Math.round(usual.high)) },
              { at: usual.middle, label: 'Usual' },
              { at: usual.low, label: String(Math.round(usual.low)) },
            ]
          : [Math.max(...told), Math.min(...told)].map((at) => ({ at, label: String(Math.round(at)) }))
      }
      color={theme.accent}
      label="Resting heart rate"
      title={title}
      what={what}
      note={note ?? 'Resting heart rate each day'}
      from="Previous 4 weeks"
      fromWhat={say(before)}
      to="Last 7 days"
      toWhat={say(week)}
      read={(index) => {
        const value = values[index];
        return { when: formatDay(dates[index]!), what: say(value) ?? 'Nothing recorded' };
      }}>
      {({ x, y, width, column, focused }) => (
        <>
          {usual ? <RoundedRect x={0} y={y(usual.high)} width={width} height={y(usual.low) - y(usual.high)} r={2} color={theme.accentTrackMuted} opacity={0.6} /> : null}
          {/* Under the dots: they are the readings, and it only sums them up. */}
          {focused === null && before != null ? <Line p1={vec(PART, y(before))} p2={vec(x(first) - column / 2 - PART, y(before))} color={theme.textSecondary} strokeWidth={1.5} /> : null}
          {focused === null && week != null ? <Line p1={vec(x(first) - column / 2 + PART, y(week))} p2={vec(width - PART, y(week))} color={theme.text} strokeWidth={1.5} /> : null}
          {values.map((value, index) =>
            value === null ? null : (
              <DayDot
                key={dates[index]}
                x={x(index)}
                y={y(value)}
                r={Math.min(4, column * 0.4)}
                color={theme.accent}
                outside={usual !== null && (Math.round(value) > Math.round(usual.high) || Math.round(value) < Math.round(usual.low))}
                opacity={(focused === null ? index >= first : index === focused) ? 1 : EARLIER}
              />
            ),
          )}
        </>
      )}
    </ScrubChart>
  );
}

/** What the graph spans: the usual in the middle of it, so that a day outside is seen to leave it. */
export function heartRange(values: readonly number[], usual: Signal['usual'], air: number): { low: number; high: number } {
  const room = usual ? (usual.high - usual.low) * 0.4 : air;
  return {
    low: Math.min(usual ? usual.low - room : Infinity, ...values.map((value) => value - (usual ? 2 : air))),
    high: Math.max(usual ? usual.high + room : -Infinity, ...values.map((value) => value + (usual ? 2 : air))),
  };
}
