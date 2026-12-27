import { Canvas, DashPathEffect, Line, vec } from '@shopify/react-native-skia';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { DenseLabelScale, Spacing } from '@/constants/theme';
import { useColumnScrub } from '@/hooks/use-column-scrub';
import { useTheme } from '@/hooks/use-theme';

/** Room on the right for the levels' names, so that the plot starts where the page's words do. */
const GUTTER = 46;
const LABEL = 16;
/** Room over the highest mark. */
const TOP = 8;
/** From the plot down to the line its time runs along. */
const AXIS = 6;
const WEEK = 7;

export type Plot = {
  width: number;
  bottom: number;
  column: number;
  x: (index: number) => number;
  y: (value: number) => number;
  /** The column under a finger. */
  focused: number | null;
};

/**
 * The one frame every graph behind an answer is drawn in.
 *
 * Over it stands the figure the answer rests on, and a finger on the graph puts a day's own in the
 * same place. Its time runs along the foot in weeks, the ones being judged lit.
 */
export function ScrubChart({
  count,
  judged,
  height = 168,
  weeks = false,
  low = 0,
  high,
  levels,
  color,
  label,
  title,
  what,
  note,
  from,
  fromWhat,
  to,
  toWhat,
  read,
  children,
}: {
  count: number;
  /** How many of the last columns the answer rests on. */
  judged: number;
  height?: number;
  /** The columns are days, and their line is broken into weeks. */
  weeks?: boolean;
  /** What the foot and the top of the graph stand for. */
  low?: number;
  high: number;
  /** Named on the right. With `line`, drawn behind the marks as well. */
  levels: readonly { at: number; label: string; line?: boolean }[];
  color: string;
  /** What the graph is of, for a screen reader. */
  label: string;
  /** What is said of all its days. It steps back while one of them is being read. */
  title?: ReactNode;
  /** The figure at rest, and what it is held against. */
  what?: string;
  note: string;
  /** What each part of its time is, and its figure. The second is the part being judged. */
  from: string;
  fromWhat?: string;
  to: string;
  toWhat?: string;
  read: (index: number) => { when: string; what: string };
  children: (plot: Plot) => ReactNode;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const across = Math.max(0, width - GUTTER);
  const column = Math.max(1, across / Math.max(1, count));
  const { focused, step, gesture } = useColumnScrub({ count, left: 0, column });
  const y = (value: number) => height - ((Math.min(value, high) - low) / (high - low)) * (height - TOP);
  const x = (index: number) => (index + 0.5) * column;
  const said = read(focused ?? count - 1);
  const shown = focused === null ? { what, when: note } : said;
  const spans = weeks ? Array.from({ length: Math.ceil(count / WEEK) }, (_, i) => ({ end: count - i * WEEK, start: Math.max(0, count - (i + 1) * WEEK) })) : [{ start: 0, end: count }];
  return (
    <View style={styles.chart}>
      {title ? <View style={focused === null ? undefined : styles.back}>{title}</View> : null}
      {/* The adjustable below says the same for a screen reader. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {shown.what ? (
          <ThemedText type="heading" numberOfLines={1} style={styles.what}>
            {shown.what}
          </ThemedText>
        ) : null}
        <ThemedText themeColor="textSecondary">{shown.when}</ThemedText>
      </View>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={[label, what, note.replace(/\.$/, '')].filter(Boolean).join('. ')}
          accessibilityValue={{ text: `${said.when}, ${said.what}` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => step(nativeEvent.actionName === 'increment' ? 1 : -1)}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <View style={{ height: height + AXIS + 2 }}>
            {width > 0 ? (
              <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
                {levels.map(({ at, line }) =>
                  line ? (
                    // Dashed, so it can't be taken for one of the averages.
                    <Line key={at} p1={vec(0, y(at))} p2={vec(across, y(at))} color={theme.textDisabled} strokeWidth={1}>
                      <DashPathEffect intervals={[3, 3]} />
                    </Line>
                  ) : null,
                )}
                {focused === null ? null : <Line p1={vec(x(focused), 0)} p2={vec(x(focused), height + AXIS)} color={theme.textDisabled} strokeWidth={1} />}
                {children({ width: across, bottom: height, column, x, y, focused })}
                {spans.map(({ start, end }) => (
                  <Line
                    key={start}
                    p1={vec(start * column + 2, height + AXIS)}
                    p2={vec(end * column - 2, height + AXIS)}
                    color={end > count - judged ? color : theme.textDisabled}
                    strokeWidth={1.5}
                    strokeCap="round"
                  />
                ))}
              </Canvas>
            ) : null}
            {levels.map((level) => (
              <ThemedText
                key={level.at}
                type="smallCompact"
                themeColor="textSecondary"
                maxFontSizeMultiplier={DenseLabelScale}
                numberOfLines={1}
                style={[styles.level, { top: y(level.at) - LABEL / 2 }]}>
                {level.label}
              </ThemedText>
            ))}
          </View>
          <View style={styles.ends}>
            {[
              { name: from, figure: fromWhat, lit: false },
              { name: to, figure: toWhat, lit: judged > 0 && judged < count },
            ].map(({ name, figure, lit }, last) => (
              <View key={name} style={last ? styles.end : undefined}>
                {[name, figure].map((line) =>
                  line ? (
                    <ThemedText key={line} type="small" themeColor={lit ? 'text' : 'textSecondary'} maxFontSizeMultiplier={DenseLabelScale} style={styles.tabular}>
                      {line}
                    </ThemedText>
                  ) : null,
                )}
              </View>
            ))}
          </View>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: Spacing.medium },
  back: { opacity: 0.35 },
  what: { fontSize: 22, lineHeight: 28, fontVariant: ['tabular-nums'] },
  level: { position: 'absolute', right: 0, width: GUTTER - Spacing.two, height: LABEL },
  end: { alignItems: 'flex-end' },
  tabular: { fontVariant: ['tabular-nums'] },
  ends: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: Spacing.one, marginRight: GUTTER },
});
