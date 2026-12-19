import { Host, Switch } from '@expo/ui/jetpack-compose';
import { semantics } from '@expo/ui/jetpack-compose/modifiers';

import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';

import type { AppSwitchProps } from './app-switch.ios';

/** The Material 3 half of the app's switch; see `app-switch.ios.tsx`. */
export function AppSwitch({ value, onValueChange, label }: AppSwitchProps) {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  return (
    <Host matchContents colorScheme={scheme}>
      <Switch
        value={value}
        onCheckedChange={onValueChange}
        // The app's own roles rather than a palette derived from the wallpaper: on is the accent
        // every other chosen thing wears, off is the groove an unticked ring is drawn in.
        colors={{
          checkedTrackColor: theme.accent,
          checkedBorderColor: theme.accent,
          checkedThumbColor: theme.accentText,
          uncheckedTrackColor: theme.backgroundSelected,
          uncheckedBorderColor: theme.controlTrack,
          uncheckedThumbColor: theme.controlTrack,
        }}
        modifiers={[semantics({ contentDescription: label })]}
      />
    </Host>
  );
}
