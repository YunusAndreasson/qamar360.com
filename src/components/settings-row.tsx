import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { AppSwitch } from '@/components/app-switch';
import { ThemedText } from '@/components/themed-text';
import type { IconName } from '@/constants/icons';
import { ListPressDelay } from '@/constants/motion';
import { Disabled, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { ReactNode } from 'react';

type Props = {
  /** Leading glyph (semantic name from the icon registry). */
  icon?: IconName;
  /** A leading mark drawn in the glyph's place: the account row's photo. */
  leading?: ReactNode;
  label: string;
  /** Secondary line under the label. */
  sublabel?: string;
  /** Right-aligned muted value (e.g. a version number). */
  value?: string;
  /** Show a chevron — for rows that navigate to another screen. */
  showChevron?: boolean;
  /** The row opens a menu of the values it can hold ({@link SettingsMenuRow}): up-and-down arrows
   *  in place of the chevron, which would promise a screen. */
  menu?: boolean;
  /** Spoken instead of the row's own words, when they don't say what the row is. */
  accessibilityLabel?: string;
  onPress?: () => void;
  /** Tint the icon + label with the danger color (destructive actions). */
  destructive?: boolean;
  /**
   * Swap the trailing area for a spinner while an async action runs, and block the press so a
   * slow one can't be fired twice — which is what "Reset progress" and "Delete account" want.
   *
   * Only meaningful on a **pressable** row: a static row has no press to block, and a `switchValue`
   * row renders its `Switch` in the same slot the spinner would take AND returns before the
   * `Pressable` below, so `busy` neither shows nor gates anything there. No caller sets it on one;
   * a switch that needs gating would need a real `disabled` prop rather than this.
   */
  busy?: boolean;
  /** Make this a toggle row: the trailing area becomes a `Switch` over this value. */
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
};

/**
 * One line inside a {@link SettingsSection} card. Renders as a static `View` unless `onPress`
 * is set, in which case it becomes a pressable matching the app's row idiom (`habit-row.tsx`).
 * A `switchValue` row is always static: as in the platform's own Settings, the switch is the
 * only target — the row around it isn't tappable.
 */
export function SettingsRow({
  icon,
  leading,
  label,
  sublabel,
  value,
  showChevron,
  menu,
  accessibilityLabel,
  onPress,
  destructive,
  busy,
  switchValue,
  onSwitchChange,
}: Props) {
  const theme = useTheme();
  const labelColor = destructive ? theme.danger : theme.text;
  const iconColor = destructive ? theme.danger : theme.textSecondary;

  // Everything the row says, spoken as one ("Hijri date, one day earlier") rather than left to be
  // discovered as a second element.
  const spoken = accessibilityLabel ?? [label, sublabel, value].filter(Boolean).join(', ');

  const content = (
    <>
      {leading}
      {icon ? <AppIcon name={icon} color={iconColor} /> : null}
      <View style={styles.labels}>
        <ThemedText type="rowTitle" style={{ color: labelColor }}>
          {label}
        </ThemedText>
        {sublabel ? (
          <ThemedText type="small" themeColor="textSecondary">
            {sublabel}
          </ThemedText>
        ) : null}
      </View>
      {switchValue !== undefined ? (
        // No app haptic here: a switch is a native control and the OS already vibrates for it
        // (see the haptics vocabulary).
        <AppSwitch value={switchValue} onValueChange={(next) => onSwitchChange?.(next)} label={label} />
      ) : busy ? (
        <ActivityIndicator color={iconColor} />
      ) : value || showChevron || menu ? (
        // A row that opens something keeps its chevron even when it states a value — the iOS
        // Settings idiom ("Hijri date  As calculated  ›"). The value used to win outright, so the
        // two rows that both state and open looked like read-outs nobody could tap. One group that
        // never shrinks, so the label beside it is what gives way.
        <View style={styles.trailing}>
          {value ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.value}>
              {value}
            </ThemedText>
          ) : null}
          {showChevron ? <AppIcon name="chevronRight" size={16} color={theme.textSecondary} /> : null}
          {menu ? <AppIcon name="unfoldMore" size={16} color={theme.textSecondary} /> : null}
        </View>
      ) : null}
    </>
  );

  if (!onPress || switchValue !== undefined) {
    // On iOS a menu row's press belongs to the menu around it, so the row has to say what it is.
    const button = menu ? ({ accessible: true, accessibilityRole: 'button', accessibilityLabel: spoken } as const) : null;
    return (
      <View {...button} style={styles.row}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      unstable_pressDelay={ListPressDelay}
      disabled={busy}
      android_ripple={{ color: theme.backgroundSelected }}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={{ disabled: !!busy, busy: !!busy }}
      // A background highlight, not a dim: the press every other list row in the app gives
      // (`SheetRow`, the day's rows), and the one the platform's own grouped lists use.
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.backgroundSelected }, busy && styles.faded]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Single-line rows use the platform minimum. Longer labels and values grow in place.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.medium,
  },
  labels: { flex: 1, gap: Spacing.half },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, maxWidth: '50%' },
  value: { flexShrink: 1, textAlign: 'right' },
  faded: { opacity: Disabled },
});
