import { Line, vec } from '@shopify/react-native-skia';

import { DayDot } from '@/components/day-dot';
import { ScrubChart } from '@/components/scrub-chart';
import { ChartStroke } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { HeartSummary } from '@/lib/health-record';

/** Beats of room above the highest and below the lowest, so a steady heart draws a level line. */
const AIR = 6;

/** Resting heart rate over the twelve Hijri months up to this one, by each one's average. */
export function HeartYear({ months }: { months: HeartSummary['months'] }) {
  const theme = useTheme();
  const known = months.flatMap(({ reading }) => (reading ? [reading.average] : []));
  const [least, most] = [Math.min(...known), Math.max(...known)];
  const say = (index: number) => {
    const { name, reading } = months[index]!;
    return { when: name, what: reading ? `${Math.round(reading.average)} bpm` : 'Nothing recorded' };
  };
  const last = say(months.length - 1);
  return (
    <ScrubChart
      count={months.length}
      judged={0}
      height={96}
      low={least - AIR}
      high={most + AIR}
      levels={(Math.round(most) - Math.round(least) < 3 ? [most] : [most, least]).map((at) => ({ at, label: String(Math.round(at)) }))}
      color={theme.accent}
      label="Resting heart rate over the year"
      what={last.what}
      note={`${last.when}, on average`}
      from={months[0]!.name}
      to={months.at(-1)!.name}
      read={say}>
      {({ x, y, focused }) => {
        const dots = months.flatMap(({ reading }, index) => (reading ? [{ index, at: vec(x(index), y(reading.average)) }] : []));
        return (
          <>
            {/* A month with nothing recorded breaks the line: it isn't known to have been level. */}
            {dots.map(({ index, at }, i) =>
              dots[i + 1]?.index === index + 1 ? <Line key={index} p1={at} p2={dots[i + 1]!.at} color={theme.accent} strokeWidth={ChartStroke.trend} strokeCap="round" /> : null,
            )}
            {dots.map(({ index, at }) => (
              <DayDot key={`dot${index}`} x={at.x} y={at.y} r={index === focused ? 5 : 3.5} color={theme.accent} outside={false} />
            ))}
          </>
        );
      }}
    </ScrubChart>
  );
}
