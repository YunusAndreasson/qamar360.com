import {
  Box,
  DropdownMenuGroup,
  DropdownMenuPopup,
  Host,
  SelectableDropdownMenuItem,
  Text,
} from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SettingsRow } from '@/components/settings-row';
import { Spacing } from '@/constants/theme';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';
import { haptics } from '@/lib/haptics';

import type { SettingsMenuRowProps } from './settings-menu-row';

/**
 * The Material half of the menu row; see `settings-menu-row.tsx`. The row is an ordinary button and
 * the menu hangs from a point under its value.
 *
 * Not `@expo/ui`'s own `MenuView`, which sizes its trigger to the content (the row shrinks to its
 * words) and marks the current value in a palette taken from the wallpaper. The surface is the raised
 * one, since the menu opens over cards in `backgroundElement`; the check alone marks the choice.
 */
export function SettingsMenuRow<T extends string>({ icon, label, options, value, onChange }: SettingsMenuRowProps<T>) {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  const [open, setOpen] = useState(false);

  const choose = (next: T) => {
    setOpen(false);
    if (next === value) return;
    haptics.selection();
    onChange(next);
  };

  return (
    <View>
      <SettingsRow
        icon={icon}
        label={label}
        value={options.find((option) => option.value === value)?.label}
        menu
        onPress={() => setOpen(true)}
      />
      <View style={styles.anchor}>
        <Host colorScheme={scheme} matchContents>
          <Box>
            <DropdownMenuPopup expanded={open} onDismissRequest={() => setOpen(false)}>
              <DropdownMenuGroup containerColor={theme.backgroundElevated}>
                {options.map((option, index) => (
                  <SelectableDropdownMenuItem
                    key={option.value}
                    selected={option.value === value}
                    shapes={{ index, count: options.length }}
                    onClick={() => choose(option.value)}
                    colors={{
                      containerColor: theme.backgroundElevated,
                      textColor: theme.text,
                      selectedContainerColor: theme.backgroundElevated,
                      selectedTextColor: theme.text,
                      selectedLeadingIconColor: theme.accent,
                    }}>
                    <SelectableDropdownMenuItem.Text>
                      <Text>{option.label}</Text>
                    </SelectableDropdownMenuItem.Text>
                    <SelectableDropdownMenuItem.SelectedLeadingIcon>
                      <Text>✓</Text>
                    </SelectableDropdownMenuItem.SelectedLeadingIcon>
                  </SelectableDropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuPopup>
          </Box>
        </Host>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // A point under the value, at the row's end: it draws nothing itself.
  anchor: { position: 'absolute', right: Spacing.three, bottom: Spacing.two },
});
