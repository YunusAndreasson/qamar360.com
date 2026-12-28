import { Platform } from 'react-native';
import { KeyboardToolbar, type KeyboardToolbarProps } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';

/** The bar is drawn on iOS only (see {@link FormKeyboardToolbar}). */
const SHOWN = Platform.OS === 'ios';

/** How much of the screen the bar takes above the keyboard: what a scroll view under it adds to
 *  its `bottomOffset` so the focused field clears the bar and not just the keys. 42 is the
 *  library's own bar height, which it does not export. */
export const FORM_TOOLBAR_HEIGHT = SHOWN ? 42 : 0;

const tones = (scheme: 'light' | 'dark') => ({
  primary: Colors[scheme].accent,
  disabled: Colors[scheme].textDisabled,
  background: Colors[scheme].backgroundElement,
  ripple: Colors[scheme].backgroundSelected,
});
const THEME: KeyboardToolbarProps['theme'] = { light: tones('light'), dark: tones('dark') };

/**
 * The bar over the keyboard on a form with a number field: back, forward, Done.
 *
 * iOS's number pad has no return key, so a count typed into one had no way to put the keyboard
 * away except dragging the form, which nothing on screen says. Android's number pad carries its
 * own action key, so nothing is drawn there. Render it as a sibling AFTER the form's scroll view.
 */
export function FormKeyboardToolbar() {
  return SHOWN ? <Toolbar /> : null;
}

function Toolbar() {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardToolbar theme={THEME} insets={insets}>
      <KeyboardToolbar.Prev />
      <KeyboardToolbar.Next />
      <KeyboardToolbar.Done />
    </KeyboardToolbar>
  );
}
