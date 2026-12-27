import { Circle } from '@shopify/react-native-skia';

import { useTheme } from '@/hooks/use-theme';

/** One day's reading. Outside the reader's usual it is an open ring, a little larger: told by its
 *  shape as well as its place, and never by a colour that says something is wrong. */
export function DayDot({ x, y, r, color, outside, opacity = 1 }: { x: number; y: number; r: number; color: string; outside: boolean; opacity?: number }) {
  const theme = useTheme();
  return outside ? (
    <>
      <Circle cx={x} cy={y} r={r + 0.5} color={theme.background} />
      <Circle cx={x} cy={y} r={r + 0.5} color={color} style="stroke" strokeWidth={1.75} opacity={opacity} />
    </>
  ) : (
    <Circle cx={x} cy={y} r={r} color={color} opacity={opacity} />
  );
}
