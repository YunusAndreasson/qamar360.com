import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { FieldLabel } from '@/components/field-label';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { DenseLabelScale, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { momentCellWidth } from '@/lib/form-grid';
import { MOMENT_GROUPS, MOMENTS, type MomentKey } from '@/lib/moments';

/**
 * The stack editors' moment picker: a uniform grid of icon-over-label cells, one labeled
 * group per row-block (prayers, other deeds, bare times of day), so all the choices are visible
 * and column-aligned at once. Always optional: a single selection across all groups; tap the
 * selected cell again to clear (no "None" cell to weigh the grid down).
 *
 * One lede carries the whole relation — the stack runs *after* the deed you pick. It used to be
 * carried by the group titles ("AFTER A PRAYER"), which meant the screen said "after" three times
 * and the stack names it prefills said it a fourth; said once here, it is said where the choice is
 * actually being made.
 */
export function MomentPicker({
  value,
  onChange,
}: {
  value: MomentKey | null;
  onChange: (value: MomentKey | null) => void;
}) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  // Native sheets can be narrower than the window. Measure one grid for all groups.
  const [gridWidth, setGridWidth] = useState<number>();
  const cellWidth = momentCellWidth(gridWidth ?? width - Spacing.four * 2, fontScale);
  return (
    <>
      <ThemedText type="small" themeColor="textSecondary" style={styles.lede}>
        What comes right before this stack? (Optional)
      </ThemedText>
      {MOMENT_GROUPS.map((group, index) => (
        <View key={group.key}>
          <FieldLabel style={styles.label}>{group.title}</FieldLabel>
          <View style={styles.grid} onLayout={index === 0 ? (e) => setGridWidth(e.nativeEvent.layout.width) : undefined}>
            {group.moments.map((key) => {
              const selected = value === key;
              const tint = selected ? theme.accent : theme.textSecondary;
              return (
                <PressableScale
                  key={key}
                  onPress={() => onChange(selected ? null : key)}
                  android_ripple={{ color: theme.backgroundSelected }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`Anchor to ${MOMENTS[key].label}`}
                  style={[
                    styles.cell,
                    {
                      width: cellWidth,
                      backgroundColor: selected ? theme.accentSubtle : theme.backgroundElement,
                      borderColor: selected ? theme.accent : theme.border,
                    },
                  ]}>
                  <AppIcon name={MOMENTS[key].icon} size={22} color={tint} />
                  <ThemedText
                    type="smallCompact"
                    maxFontSizeMultiplier={DenseLabelScale}
                    style={[styles.cellLabel, { color: tint }]}>
                    {MOMENTS[key].label}
                  </ThemedText>
                </PressableScale>
              );
            })}
          </View>
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
        {value === null ? 'The stack uses the selected icon.' : 'Tap the selected moment again to clear it.'}
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  // Sits above the first group's own marginTop, so the lede belongs to the picker as a whole
  // rather than to the prayers block under it.
  lede: { marginTop: Spacing.four },
  label: { marginTop: Spacing.medium },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.two },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.medium,
    paddingHorizontal: Spacing.one,
    borderRadius: Radius.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
  // Centred so a one-line cell ("Woke up") reads level with its two-line neighbours.
  cellLabel: { textAlign: 'center' },
  hint: { marginTop: Spacing.three },
});
