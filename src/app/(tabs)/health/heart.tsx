import { Canvas, Circle, Line, RoundedRect, vec } from '@shopify/react-native-skia';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { HealthDetail, Key } from '@/components/health-detail';
import { HealthRow } from '@/components/health-row';
import { ScrubCaption } from '@/components/scrub-caption';
import { ThemedText } from '@/components/themed-text';
import { DenseLabelScale } from '@/constants/theme';
import { useBackIfStale } from '@/hooks/use-back-if-stale';
import { useColumnScrub } from '@/hooks/use-column-scrub';
import { useHealth } from '@/hooks/use-health';
import { useTheme } from '@/hooks/use-theme';

const HEIGHT = 200;
const LEFT = 34;
const LABEL = 16;
const RANGE = 8;
const NUMERAL = 28;
/** Beats of room above the highest and below the lowest. */
const AIR = 3;

/** Resting heart rate over the twelve Hijri months up to this one, led by the month the tab is on. */
export default function HeartScreen() {
  const theme = useTheme();
  const { heart, back, loading } = useHealth();
  const [width, setWidth] = useState(0);
  const months = heart?.months ?? [];
  const column = Math.max(1, (width - LEFT) / Math.max(1, months.length));
  const { focused, step, gesture } = useColumnScrub({ count: months.length, left: LEFT, column });
  const shown = months.at(-1 - back);
  const current = shown?.reading;
  useBackIfStale(!current && !loading);
  if (!heart || !shown || !current) return null;

  const read = months.flatMap(({ reading }) => (reading ? [reading] : []));
  const low = Math.floor(Math.min(...read.map((r) => r.low)) - AIR);
  const high = Math.ceil(Math.max(...read.map((r) => r.high)) + AIR);
  const every = high - low > 40 ? 20 : high - low > 18 ? 10 : 5;
  const lines: number[] = [];
  for (let at = Math.ceil(low / every) * every; at <= high; at += every) lines.push(at);
  const y = (beats: number) => HEIGHT - ((beats - low) / (high - low)) * HEIGHT;
  const x = (index: number) => LEFT + (index + 0.5) * column;
  const say = (index: number) => {
    const { reading } = months[index]!;
    return reading ? `${Math.round(reading.average)} bpm, ${Math.round(reading.low)} to ${Math.round(reading.high)}` : 'Nothing recorded';
  };

  return (
    <HealthDetail
      figure={String(Math.round(current.average))}
      unit={back === 0 ? 'bpm at rest' : `bpm at rest in ${shown.name}`}
      caption={
        focused !== null ? (
          <ScrubCaption when={months[focused]!.name} what={say(focused)} />
        ) : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              Twelve months
            </ThemedText>
            <Key color={theme.accentTrack} tall>
              Range in the month
            </Key>
          </>
        )
      }
      rows={[
        heart.fasting !== null ? <HealthRow key="fasting" label="Fasting days" value={`${Math.round(heart.fasting)} bpm`} /> : null,
        heart.otherwise !== null ? <HealthRow key="other" label="Other days" value={`${Math.round(heart.otherwise)} bpm`} /> : null,
        heart.fitness !== null ? <HealthRow key="fitness" label="Cardio fitness, VO2 max" value={heart.fitness.toFixed(1)} /> : null,
      ]}>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Resting heart rate, twelve Hijri months"
          accessibilityValue={{ text: `${months[focused ?? months.length - 1]!.name}, ${say(focused ?? months.length - 1)}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <View style={styles.plot}>
            {width > 0 ? (
              <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
                {lines.map((at) => (
                  <Line key={at} p1={vec(LEFT, y(at))} p2={vec(width, y(at))} color={theme.border} strokeWidth={0.75} />
                ))}
                {months.map(({ reading }, index) =>
                  reading ? (
                    <RoundedRect
                      key={index}
                      x={x(index) - RANGE / 2}
                      y={y(reading.high) - RANGE / 2}
                      width={RANGE}
                      height={y(reading.low) - y(reading.high) + RANGE}
                      r={RANGE / 2}
                      color={theme.accentTrack}
                    />
                  ) : null,
                )}
                {months.map(({ reading }, index) =>
                  reading ? <Circle key={index} cx={x(index)} cy={y(reading.average)} r={3.5} color={theme.accent} /> : null,
                )}
              </Canvas>
            ) : null}
            {lines.map((at) => (
              <ThemedText
                key={at}
                type="smallCompact"
                themeColor="textSecondary"
                maxFontSizeMultiplier={DenseLabelScale}
                style={[styles.label, { top: y(at) - LABEL / 2 }]}>
                {at}
              </ThemedText>
            ))}
          </View>
          {/* The months by their number, as in the year on Progress. Ramaḍān is the 9th, and is set apart. */}
          <View style={styles.axis}>
            {width > 0
              ? months.map(({ month, ramadan }, index) => (
                  <ThemedText
                    key={index}
                    type={ramadan ? 'smallCompactBold' : 'smallCompact'}
                    themeColor={ramadan ? 'text' : 'textSecondary'}
                    maxFontSizeMultiplier={DenseLabelScale}
                    style={[styles.numeral, { left: x(index) - NUMERAL / 2 }]}>
                    {month}
                  </ThemedText>
                ))
              : null}
          </View>
        </View>
      </GestureDetector>
    </HealthDetail>
  );
}

const styles = StyleSheet.create({
  plot: { height: HEIGHT },
  label: { position: 'absolute', left: 0, height: LABEL },
  axis: { height: 28 },
  numeral: { position: 'absolute', top: 10, width: NUMERAL, textAlign: 'center' },
});
