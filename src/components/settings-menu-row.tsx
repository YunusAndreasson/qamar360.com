import { MenuView } from '@expo/ui/community/menu';
import { StyleSheet, View } from 'react-native';

import { SettingsRow } from '@/components/settings-row';
import type { IconName } from '@/constants/icons';
import { useEffectiveScheme } from '@/hooks/use-theme';
import { haptics } from '@/lib/haptics';

export type SettingsMenuRowProps<T extends string> = {
  icon: IconName;
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/**
 * A setting that is one of a few values, set once and left: the row states the value it has, and the
 * phone's own menu opens from it, marks the current one and closes on the choice. A segmented bar
 * kept every choice on screen for good, for a thing changed once a year.
 *
 * SwiftUI's menu here, which takes the press itself, so the row inside is a plain view that says it
 * is a button. Android has a file of its own (`settings-menu-row.android.tsx`).
 */
export function SettingsMenuRow<T extends string>({ icon, label, options, value, onChange }: SettingsMenuRowProps<T>) {
  const scheme = useEffectiveScheme();
  return (
    <MenuView
      colorScheme={scheme}
      actions={options.map((option) => ({
        id: option.value,
        title: option.label,
        state: option.value === value ? 'on' : 'off',
      }))}
      onPressAction={({ nativeEvent }) => {
        const chosen = options.find((option) => option.value === nativeEvent.event);
        if (!chosen || chosen.value === value) return;
        haptics.selection();
        onChange(chosen.value);
      }}>
      {/* The menu lays its trigger out at no more than the row's width, not at exactly that: with no
          width of its own the row shrinks to its value and draws it over the icon. `collapsable`
          keeps the view the menu measures. */}
      <View collapsable={false} style={styles.trigger}>
        <SettingsRow icon={icon} label={label} value={options.find((option) => option.value === value)?.label} menu />
      </View>
    </MenuView>
  );
}

const styles = StyleSheet.create({
  trigger: { width: '100%' },
});
