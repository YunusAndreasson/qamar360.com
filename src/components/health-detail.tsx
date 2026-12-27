import { StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/app-screen';
import { SeparatedRows } from '@/components/separated-rows';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { DenseLabelScale, Spacing } from '@/constants/theme';

import type { ReactNode } from 'react';

/**
 * One measure on a page of its own: the figure the row led with, the graph it is the average of, and
 * the few facts that go with it.
 */
export function HealthDetail({
  figure,
  unit,
  spoken,
  caption,
  children,
  rows,
}: {
  figure: string;
  unit: string;
  spoken?: string;
  /** The line over the graph: what it spans and its key, or the reading under the finger. */
  caption: ReactNode;
  children: ReactNode;
  rows: ReactNode;
}) {
  return (
    <AppScreen transparent>
      <View accessible accessibilityLabel={spoken ?? `${figure} ${unit}`} style={styles.lead}>
        <ThemedText type="display">{figure}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {unit}
        </ThemedText>
      </View>
      <View>
        <View style={styles.caption}>{caption}</View>
        {children}
      </View>
      <Surface>
        <SeparatedRows>{rows}</SeparatedRows>
      </Surface>
    </AppScreen>
  );
}

/** What the colour or shape beside it stands for. */
export function Key({ color, children, tall = false }: { color: string; children: string; tall?: boolean }) {
  return (
    <View style={styles.key}>
      <View style={[tall ? styles.capsule : styles.swatch, { backgroundColor: color }]} />
      <ThemedText type="small" themeColor="textSecondary" maxFontSizeMultiplier={DenseLabelScale}>
        {children}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: Spacing.two + Spacing.half },
  caption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.three, minHeight: 24 },
  key: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  swatch: { width: 9, height: 9, borderRadius: 2 },
  capsule: { width: 8, height: 15, borderRadius: 4 },
});
