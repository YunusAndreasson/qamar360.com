import { AlphaType, Circle, ColorType, Group, Image, Line, LinearGradient, Path, Rect, rect, RoundedRect, rrect, Skia, vec, type SkImage } from '@shopify/react-native-skia';

import { Horizon } from '@/constants/horizon';
import type { Colors } from '@/constants/theme';
import type { Place } from '@/lib/ephemeris';
import { columnX, joined, paintGround, upAndAbout, yAt, type HealthDay, type HorizonLayout, STEP_SLOT_MS } from '@/lib/health-month';
import type { IslamicDay } from '@/lib/islamic-day';
import { moonIllumination, moonPhasePath } from '@/lib/moon';

type Theme = (typeof Colors)['light' | 'dark'];

export function groundImage(days: readonly IslamicDay[], layout: HorizonLayout, place: Place, scheme: 'light' | 'dark'): SkImage | null {
  const { pixels, columns, rows } = paintGround(days, layout, place, Horizon[scheme].sky);
  return Skia.Image.MakeImage(
    { width: columns, height: rows, alphaType: AlphaType.Premul, colorType: ColorType.RGBA_8888 },
    Skia.Data.fromBytes(pixels),
    columns * 4,
  );
}

/** Thirty moons for an axis: each day stands on its own. `r` is the disc's radius. */
export function MoonRow({ count, length, x, y, r, colors, scheme }: {
  count: number; length: number; x: (index: number) => number; y: number; r: number; colors: Theme; scheme: 'light' | 'dark';
}) {
  return (
    <Group>
      {Array.from({ length: count }, (_, i) => {
        const { illumination, waxing } = moonIllumination(i + 1, length);
        return (
          <Group key={i}>
            <Circle cx={x(i)} cy={y} r={r} color={scheme === 'dark' ? colors.backgroundElevated : colors.moonNight} />
            <Path path={moonPhasePath(x(i), y, r - (scheme === 'dark' ? 0 : 0.6), illumination, waxing)} color={colors.moonlight} opacity={0.92} />
          </Group>
        );
      })}
    </Group>
  );
}

type Props = {
  days: readonly HealthDay[];
  layout: HorizonLayout;
  ground: SkImage | null;
  /** How many days `ground` starts before the first one. */
  lead: number;
  colors: Theme;
  scheme: 'light' | 'dark';
};

export function MonthHorizonDrawing({ days, layout, ground, lead, colors, scheme }: Props) {
  const { column, left, width, height, horizon } = layout;
  const bar = Math.min(7, column * 0.62);
  // One tone cannot clear both a lapis night and a white morning, so by day the bar is a step deeper.
  const asleep = Horizon[scheme].asleep;
  const gold = scheme === 'dark' ? colors.complete : colors.moonlight;
  return (
    <Group>
      {ground ? (
        <Image image={ground} x={left - lead * column} y={0} width={ground.width() * column} height={height} fit="fill"
          sampling={{ B: 1 / 3, C: 1 / 3 }} />
      ) : null}
      <Line p1={vec(left - 18, horizon)} p2={vec(width, horizon)} color={Horizon[scheme].line} strokeWidth={0.75} opacity={0.35} />
      {days.map((day, i) => {
        const x = columnX(layout, i);
        const maghrib = yAt(layout, day, day.end);
        return (
          <Group key={day.date}>
            {upAndAbout(day).map((span) => (
              <Line key={span.start} p1={vec(x, yAt(layout, day, span.start) - 1)} p2={vec(x, yAt(layout, day, span.end) + 1)}
                color={Horizon[scheme].up} strokeWidth={1.5} strokeCap="round" />
            ))}
            {day.fasted ? (
              <Path path={`M${x} ${horizon}L${x} ${maghrib}`} style="stroke" strokeWidth={1.75} strokeCap="round">
                <LinearGradient start={vec(0, horizon)} end={vec(0, yAt(layout, day, day.sunrise))} colors={[gold, colors.complete]} />
              </Path>
            ) : null}
            {joined(day).map((run) => {
              const top = yAt(layout, day, run.end);
              const shape = rrect(rect(x - bar / 2, top, bar, yAt(layout, day, run.start) - top), bar / 2, bar / 2);
              return (
                <Group key={run.start} clip={shape}>
                  <Rect rect={shape.rect}>
                    <LinearGradient start={vec(0, horizon)} end={vec(0, yAt(layout, day, day.sunrise))} colors={[...asleep]} />
                  </Rect>
                  {day.kept.map((span) => {
                    const y = yAt(layout, day, span.end);
                    const h = Math.max(3, yAt(layout, day, span.start) - y);
                    return <Rect key={span.start} x={x - bar} y={y} width={bar * 2} height={h} color={gold} />;
                  })}
                </Group>
              );
            })}
          </Group>
        );
      })}
    </Group>
  );
}

type DayProps = {
  day: HealthDay;
  layout: HorizonLayout;
  ground: SkImage | null;
  colors: Theme;
  scheme: 'light' | 'dark';
  /** Where the sleep bar's centre and the movement axis stand. */
  bar: { x: number; width: number };
  axis: { x: number; reach: number };
};

/** One column of the month, close enough to read: the same sky, sleep, thread and steps. */
export function DayHorizonDrawing({ day, layout, ground, colors, scheme, bar, axis }: DayProps) {
  const { width, height, horizon } = layout;
  const gold = scheme === 'dark' ? colors.complete : colors.moonlight;
  const sunrise = yAt(layout, day, day.sunrise);
  const maghrib = yAt(layout, day, day.end);
  return (
    <Group>
      {ground ? <Image image={ground} x={0} y={0} width={width} height={height} fit="fill" sampling={{ B: 1 / 3, C: 1 / 3 }} /> : null}
      <Line p1={vec(bar.x - bar.width, horizon)} p2={vec(width, horizon)} color={Horizon[scheme].line} strokeWidth={0.75} opacity={0.35} />
      {day.steps.map((steps, i) => {
        if (steps === 0) return null;
        const y = yAt(layout, day, Math.min(day.end, day.start + (i + 1) * STEP_SLOT_MS));
        const bottom = yAt(layout, day, day.start + i * STEP_SLOT_MS);
        const night = y > sunrise;
        return (
          <RoundedRect key={i} x={axis.x} y={y + 1} width={Math.max(2, Math.min(1, steps / 3200) * axis.reach)} height={Math.max(1, bottom - y - 2)} r={2}
            color={scheme === 'light' && night ? colors.accentTrackStrong : colors.accent} opacity={0.75} />
        );
      })}
      {day.fasted ? (
        <Path path={`M${bar.x} ${horizon}L${bar.x} ${maghrib}`} style="stroke" strokeWidth={1.75} strokeCap="round">
          <LinearGradient start={vec(0, horizon)} end={vec(0, sunrise)} colors={[gold, colors.complete]} />
        </Path>
      ) : null}
      {joined(day).map((run) => {
        const top = yAt(layout, day, run.end);
        const shape = rrect(rect(bar.x - bar.width / 2, top, bar.width, yAt(layout, day, run.start) - top), bar.width / 2.6, bar.width / 2.6);
        return (
          <Group key={run.start} clip={shape}>
            <Rect rect={shape.rect}>
              <LinearGradient start={vec(0, horizon)} end={vec(0, sunrise)} colors={[...Horizon[scheme].asleep]} />
            </Rect>
            {day.kept.map((span) => {
              const y = yAt(layout, day, span.end);
              return <Rect key={span.start} x={bar.x - bar.width} y={y} width={bar.width * 2} height={yAt(layout, day, span.start) - y} color={gold} />;
            })}
          </Group>
        );
      })}
    </Group>
  );
}
