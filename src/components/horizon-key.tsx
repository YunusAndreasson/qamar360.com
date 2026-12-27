import { StyleSheet, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Horizon } from '@/constants/horizon';
import { DenseLabelScale, Spacing } from '@/constants/theme';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';

/** What the marks in the month's picture are, under it. */
export function HorizonKey({ measured }: { /** Whether sleep and steps are read here, or only ticks. */ measured: boolean }) {
  const theme = useTheme();
  const colors = Horizon[useEffectiveScheme()];
  return (
    <View style={styles.key}>
      {measured ? <Mark style={[styles.bar, { backgroundColor: colors.asleep[1] }]}>Asleep</Mark> : null}
      {measured ? <Mark style={[styles.thread, { backgroundColor: colors.up }]}>Up and about</Mark> : null}
      <Mark style={[styles.wake, { backgroundColor: theme.complete }]}>Up for prayer or suḥūr</Mark>
      <Mark style={[styles.thread, { backgroundColor: theme.complete }]}>Fasted</Mark>
    </View>
  );
}

function Mark({ style, children }: { style: ViewStyle[]; children: string }) {
  return (
    <View style={styles.mark}>
      <View style={style} />
      <ThemedText type="small" themeColor="textSecondary" maxFontSizeMultiplier={DenseLabelScale}>
        {children}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.three, rowGap: Spacing.one },
  mark: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  bar: { width: 7, height: 16, borderRadius: 3.5 },
  thread: { width: 2, height: 16, borderRadius: 1 },
  wake: { width: 7, height: 6 },
});
