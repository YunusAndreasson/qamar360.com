import { Canvas } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';

import { MoonRow } from '@/components/month-horizon-drawing';
import { ThemedText } from '@/components/themed-text';
import { DenseLabelScale, Spacing } from '@/constants/theme';
import { useHealth } from '@/hooks/use-health';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';

const MOONS = 12;
const NUMERAL = 28;

/**
 * A Hijri month's axis: the moon of each night, over a few of their dates.
 *
 * The phases are the scale, since that is what a Hijri date is read from. The numerals are for the
 * days nobody can tell apart by eye, and today's own is always among them.
 */
export function DayAxis({
  count,
  today = -1,
  x,
  width,
  column,
}: {
  count: number;
  /** The running day's index, or −1. */
  today?: number;
  x: (index: number) => number;
  width: number;
  column: number;
}) {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  const { hijri } = useHealth().month;
  const marked = [0, 7, 14, 21, 28].filter((index) => index < count && (today < 0 || Math.abs(index - today) > 2));
  if (today >= 0) marked.push(today);
  return (
    <View style={{ width, height: MOONS + Spacing.half + 20 }} pointerEvents="none">
      <Canvas style={{ width, height: MOONS }}>
        {hijri ? <MoonRow count={count} length={count} x={x} y={MOONS / 2} r={Math.min(4.2, column * 0.38)} colors={theme} scheme={scheme} /> : null}
      </Canvas>
      {marked.map((index) => (
        <ThemedText
          key={index}
          type={index === today ? 'smallCompactBold' : 'smallCompact'}
          themeColor={index === today ? 'text' : 'textSecondary'}
          maxFontSizeMultiplier={DenseLabelScale}
          style={[styles.numeral, { left: x(index) - NUMERAL / 2 }]}>
          {index + 1}
        </ThemedText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  numeral: { position: 'absolute', top: MOONS + Spacing.one, width: NUMERAL, textAlign: 'center' },
});
