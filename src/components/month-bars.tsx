import { Canvas, Group, Line, Rect, rect, rrect, vec } from '@shopify/react-native-skia';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { DayAxis } from '@/components/day-axis';
import { ThemedText } from '@/components/themed-text';
import { DenseLabelScale, Spacing } from '@/constants/theme';
import type { useColumnScrub } from '@/hooks/use-column-scrub';
import { useTheme } from '@/hooks/use-theme';

const HEIGHT = 200;
const PAD_TOP = 10;
const LEFT = 34;
const LABEL = 16;

export type MonthBar = { base: number; top: number };

/** A month of days as bars, on the same axis as the picture they come from. */
export function MonthBars({
  bars,
  today,
  max,
  lines,
  baseColor,
  topColor,
  scrub,
  onLayout,
  label,
  describe,
}: {
  bars: readonly MonthBar[];
  today: number;
  max: number;
  /** Quiet references across the plot, never a target: they come several at a time. */
  lines: readonly { at: number; label: string }[];
  baseColor: string;
  topColor: string;
  scrub: ReturnType<typeof useColumnScrub>;
  onLayout: (width: number) => void;
  label: string;
  describe: (index: number | null) => string;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const column = (width - LEFT) / bars.length;
  const x = (index: number) => LEFT + (index + 0.5) * column;
  const y = (value: number) => HEIGHT - (value / max) * (HEIGHT - PAD_TOP);
  const bar = Math.min(7, column * 0.62);
  return (
    <GestureDetector gesture={scrub.gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: describe(scrub.focused) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => scrub.step(nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
          onLayout(e.nativeEvent.layout.width);
        }}>
        <View style={styles.plot}>
          {width > 0 ? (
            <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
              {lines.map((line) => (
                <Line key={line.at} p1={vec(LEFT, y(line.at))} p2={vec(width, y(line.at))} color={theme.border} strokeWidth={0.75} />
              ))}
              {bars.map(({ base, top }, index) => {
                const all = base + top;
                if (all <= 0) return null;
                const left = x(index) - bar / 2;
                return (
                  <Group
                    key={index}
                    opacity={scrub.focused === null || scrub.focused === index ? 1 : 0.4}
                    // Rounded at the data's end only: the foot runs past the baseline and is cut there.
                    clip={rrect(rect(left, y(all), bar, HEIGHT - y(all) + 4), 2.5, 2.5)}>
                    <Rect x={left} y={y(all)} width={bar} height={HEIGHT - y(all)} color={topColor} />
                    <Rect x={left} y={y(base)} width={bar} height={HEIGHT - y(base)} color={baseColor} />
                  </Group>
                );
              })}
            </Canvas>
          ) : null}
          {lines.map((line) => (
            <ThemedText
              key={line.at}
              type="smallCompact"
              themeColor="textSecondary"
              maxFontSizeMultiplier={DenseLabelScale}
              style={[styles.label, { top: y(line.at) - LABEL / 2 }]}>
              {line.label}
            </ThemedText>
          ))}
        </View>
        {width > 0 ? (
          <View style={styles.axis}>
            <DayAxis count={bars.length} today={today} x={x} width={width} column={column} />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/** Where the columns stand in a plot this wide, for the finger. */
export const barColumns = (width: number, count: number) => ({ left: LEFT, column: Math.max(1, (width - LEFT) / count) });

const styles = StyleSheet.create({
  plot: { height: HEIGHT },
  label: { position: 'absolute', left: 0, height: LABEL },
  axis: { paddingTop: Spacing.two },
});
