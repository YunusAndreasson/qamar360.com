import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { ListPressDelay } from '@/constants/motion';
import { Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One line of the Health tab: a measure, its figure, and what the figure counts. With `onPress` it
 * is a way to another page, and may have no figure of its own.
 */
export function HealthRow({
  label,
  sublabel,
  value,
  unit,
  spoken,
  onPress,
}: {
  label: string;
  sublabel?: string;
  value?: string;
  unit?: string;
  /** The figure in words, where its symbols don't read aloud. */
  spoken?: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const body = (
    <>
      <View style={styles.side}>
        <ThemedText type="rowTitle">{label}</ThemedText>
        {sublabel ? (
          <ThemedText type="small" themeColor="textSecondary">
            {sublabel}
          </ThemedText>
        ) : null}
      </View>
      {value ? (
        <View style={styles.figure}>
          <ThemedText type="rowHeading" style={styles.number}>
            {value}
            {unit ? (
              <ThemedText type="small" themeColor="textSecondary">
                {` ${unit}`}
              </ThemedText>
            ) : null}
          </ThemedText>
        </View>
      ) : null}
      {onPress ? <AppIcon name="chevronRight" size={16} color={theme.textSecondary} /> : null}
    </>
  );
  const said = [label, spoken ?? [value, unit].filter(Boolean).join(' '), sublabel].filter(Boolean).join(', ');
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={said} style={styles.row}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      unstable_pressDelay={ListPressDelay}
      android_ripple={{ color: theme.backgroundSelected }}
      accessibilityRole="button"
      accessibilityLabel={said}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.backgroundSelected }]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.medium,
    minHeight: TouchTarget,
    paddingVertical: Spacing.two + Spacing.half,
    paddingHorizontal: Spacing.three,
  },
  side: { flex: 1 },
  figure: { alignItems: 'flex-end', flexShrink: 0, maxWidth: '55%' },
  number: { fontVariant: ['tabular-nums'], textAlign: 'right' },
});
