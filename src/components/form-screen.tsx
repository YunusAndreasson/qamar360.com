import { StyleSheet, type ScrollViewProps } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FORM_TOOLBAR_HEIGHT, FormKeyboardToolbar } from '@/components/form-keyboard-toolbar';
import { GeometricBackdrop } from '@/components/ornament/geometric-backdrop';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The one content gutter shared by every editor/auth form — a touch wider than the other
 * screens (`AppScreen`, `Spacing.three`) so a modal form reads as its own surface, with a
 * tight field rhythm. Exported so the few form screens that build on `AppScreen` (e.g.
 * change-password) hang off the *same* values rather than re-declaring them.
 */
export const formContentStyle = {
  paddingHorizontal: Spacing.four,
  paddingTop: Spacing.three,
  gap: Spacing.two,
} as const;

/**
 * The shared scaffold for the app's modal editor forms (habit & stack editors): a themed,
 * keyboard-friendly scroll surface carrying the same lunar-sky backdrop as every other
 * screen, padded with {@link formContentStyle}. Extracted so the two editors stay
 * pixel-identical instead of each re-declaring the container, backdrop and gutter.
 *
 * `toolbar` adds the keyboard's back / forward / Done bar ({@link FormKeyboardToolbar}) for a form
 * with a number field. The scroll view stays the first thing rendered, and the bar follows it.
 */
export function FormScreen({
  children,
  style,
  contentContainerStyle,
  toolbar = false,
  ...props
}: ScrollViewProps & { toolbar?: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <>
      <KeyboardAwareScrollView
        bottomOffset={Spacing.four + (toolbar ? FORM_TOOLBAR_HEIGHT : 0)}
        extraKeyboardSpace={Spacing.two}
        keyboardDismissMode="on-drag"
        style={[styles.container, { backgroundColor: theme.background }, style]}
        // By hand on both platforms: this scroll view doesn't opt in to iOS's automatic inset.
        contentContainerStyle={[
          styles.content,
          formContentStyle,
          { paddingBottom: insets.bottom + Spacing.five },
          contentContainerStyle,
        ]}
        keyboardShouldPersistTaps="handled"
        {...props}>
        {/* Same lunar-sky backdrop every other screen carries, so the editors aren't the odd
            ones out. Absolutely fills the surface and is non-interactive, so it renders first. */}
        <GeometricBackdrop variant="screen" />
        {children}
      </KeyboardAwareScrollView>
      {toolbar ? <FormKeyboardToolbar /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  // The sky is as tall as the content: without this it ends in a hard edge under a short form.
  content: { flexGrow: 1 },
});
