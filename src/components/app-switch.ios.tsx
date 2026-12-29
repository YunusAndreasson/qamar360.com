import { Host, Toggle } from '@expo/ui/swift-ui';
import { accessibilityLabel, labelsHidden, tint } from '@expo/ui/swift-ui/modifiers';

import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';
import { canvasColor } from '@/lib/wide-color';

export type AppSwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** What the switch turns on, for VoiceOver. The visible label is the row's own text. */
  label: string;
};

/**
 * The app's switch: the platform's own control, a SwiftUI `Toggle` here and a Material 3 `Switch`
 * on Android, in the app's accent.
 *
 * `colorScheme` is the app's effective scheme, not the device's, so the control follows the in-app
 * appearance setting along with everything around it. The label is hidden because the row already
 * shows it; it is still what VoiceOver reads.
 */
export function AppSwitch({ value, onValueChange, label }: AppSwitchProps) {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  return (
    <Host matchContents colorScheme={scheme}>
      <Toggle
        isOn={value}
        onIsOnChange={onValueChange}
        modifiers={[tint(canvasColor(theme.accent)), labelsHidden(), accessibilityLabel(label)]}
      />
    </Host>
  );
}
