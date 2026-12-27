import { Canvas, Group } from '@shopify/react-native-skia';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { DayAxis } from '@/components/day-axis';
import { groundImage, MonthHorizonDrawing } from '@/components/month-horizon-drawing';
import { ThemedText } from '@/components/themed-text';
import { Horizon } from '@/constants/horizon';
import { DenseLabelScale, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useColumnScrub } from '@/hooks/use-column-scrub';
import { SKY_LEAD, useHealth } from '@/hooks/use-health';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';
import { columnX, horizonLayout, yAt } from '@/lib/health-month';

/** Room for the words down the left ("Maghrib" at its largest), and a margin on the right. */
const GUTTER = { left: 76, right: Spacing.medium };
const LABEL = 20;
/** Points an hour: as tall as the screen allows with the averages still in view under it. */
const HOUR = { least: 11, most: 13.5 };
/** Everything on the screen that isn't the picture, title to tab bar. */
const REST_OF_SCREEN = 540;
const HOURS_DRAWN = 25.5;

/**
 * A Hijri month of nights and days, every one of them hung from its Fajr.
 *
 * One column is one Islamic day, Maghrib to Maghrib, and time runs upward: the night below the
 * line, the day above it. Under a finger it says what a day held; a tap opens that day.
 */
export function MonthHorizon({
  describe,
  children,
  onOpen,
}: {
  /** What a day comes to, for the screen reader. */
  describe: (index: number) => string;
  /** The line under the picture, told which day is under the finger. */
  children: (focused: number | null) => React.ReactNode;
  onOpen: (index: number) => void;
}) {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  const window = useWindowDimensions();
  const { month, days, sky, place, today } = useHealth();
  const colors = Horizon[scheme];

  const width = Math.min(window.width, MaxContentWidth);
  const hour = Math.min(HOUR.most, Math.max(HOUR.least, (window.height - REST_OF_SCREEN) / HOURS_DRAWN));
  const layout = horizonLayout(month.days, width, hour, GUTTER);
  const ground = groundImage(sky, layout, place, scheme);

  // Days still to come have their sky and nothing to read.
  const count = today < 0 ? days.length : today + 1;
  const { focused, step, gesture } = useColumnScrub({ count, left: layout.left, column: layout.column, onPick: onOpen });

  const first = month.days[0]!;
  return (
    <View>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${month.name}, each day from Maghrib to Maghrib`}
          accessibilityValue={{ text: describe(focused ?? count - 1) }}
          accessibilityHint="Opens the day"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
          onAccessibilityAction={({ nativeEvent }) => {
            if (nativeEvent.actionName === 'activate') onOpen(focused ?? count - 1);
            else step(nativeEvent.actionName === 'increment' ? 1 : -1);
          }}>
          <View style={{ width, height: layout.height }}>
            <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
              <Group>
                <MonthHorizonDrawing days={days} layout={layout} ground={ground} lead={SKY_LEAD} colors={theme} scheme={scheme} />
              </Group>
            </Canvas>
            {focused !== null ? (
              <View
                pointerEvents="none"
                style={[
                  styles.focus,
                  { left: columnX(layout, focused) - layout.column / 2, width: layout.column, backgroundColor: colors.onNightQuiet },
                ]}
              />
            ) : null}
            <Label top={yAt(layout, first, first.end)} color={theme.textSecondary}>
              Maghrib
            </Label>
            <Label top={layout.horizon - LABEL / 2} color={colors.onNightQuiet}>
              Fajr
            </Label>
            <Label top={yAt(layout, first, first.start) - LABEL} color={colors.onNightQuiet}>
              Maghrib
            </Label>
          </View>
          <DayAxis count={days.length} today={today} x={(index) => columnX(layout, index)} width={width} column={layout.column} />
        </View>
      </GestureDetector>
      {children(focused)}
    </View>
  );
}

function Label({ top, color, children }: { top: number; color: string; children: string }) {
  return (
    <ThemedText type="small" style={[styles.label, { top, color }]} maxFontSizeMultiplier={DenseLabelScale} numberOfLines={1}>
      {children}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute', left: Spacing.three, height: LABEL },
  focus: { position: 'absolute', top: 0, bottom: 0, opacity: 0.18, borderRadius: Radius.control },
});
