import { Canvas, Circle, DashPathEffect, Line, RoundedRect, vec } from '@shopify/react-native-skia';

import { DayDot } from '@/components/day-dot';
import { heartRange } from '@/components/heart-days';
import { useTheme } from '@/hooks/use-theme';
import type { Drawn, Signal } from '@/lib/health-recent';

const SIZE = { width: 92, height: 40 } as const;
/** Air over the highest mark, and under the lowest dot. */
const EDGE = 4;

/**
 * The days an answer rests on, small enough to stand beside its word: the graph behind it with
 * nothing to read off. The word says how it is, and this shows whose days they were.
 *
 * Bars stand on nothing, against what is enough (`level`). Dots keep to the reader's own `usual`.
 */
export function AnswerMark({ drawn, color, level, usual = null }: { drawn: Drawn; color: string; level?: number; usual?: Signal['usual'] }) {
  const theme = useTheme();
  const values = drawn.values.slice(-drawn.judged);
  const dates = drawn.dates.slice(-drawn.judged);
  const told = values.filter((value) => value !== null);
  if (!told.length) return null;
  const { width, height } = SIZE;
  const column = width / values.length;
  const x = (index: number) => (index + 0.5) * column;
  const { low, high } = level === undefined ? heartRange(told, usual, 5) : { low: 0, high: Math.max(level * 1.3, ...told) };
  const y = (value: number) => height - 1 - ((value - low) / (high - low)) * (height - 1 - EDGE);
  const bar = Math.max(2, Math.min(5, column * 0.55));
  return (
    <Canvas style={SIZE} pointerEvents="none">
      {level === undefined ? (
        usual ? (
          <RoundedRect x={0} y={y(usual.high)} width={width} height={y(usual.low) - y(usual.high)} r={2} color={theme.accentTrackMuted} opacity={0.7} />
        ) : null
      ) : (
        <Line p1={vec(0, y(level))} p2={vec(width, y(level))} color={theme.textDisabled} strokeWidth={1}>
          <DashPathEffect intervals={[3, 3]} />
        </Line>
      )}
      {values.map((value, index) =>
        value === null ? (
          // A day with nothing recorded keeps its place.
          <Circle key={dates[index]} cx={x(index)} cy={level === undefined ? height / 2 : height - 2} r={1} color={theme.textDisabled} />
        ) : level === undefined ? (
          <DayDot
            key={dates[index]}
            x={x(index)}
            y={y(value)}
            r={2.5}
            color={color}
            outside={usual !== null && (Math.round(value) > Math.round(usual.high) || Math.round(value) < Math.round(usual.low))}
          />
        ) : (
          <RoundedRect key={dates[index]} x={x(index) - bar / 2} y={Math.min(y(value), height - 3)} width={bar} height={Math.max(2, height - 1 - y(value))} r={bar / 3} color={color} />
        ),
      )}
    </Canvas>
  );
}
