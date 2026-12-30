import { Stack } from 'expo-router';
import { I18nManager, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Face, Pressed, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { NATIVE_TOOLBAR } from '@/lib/header-options';

type Props = {
  onCancel?: () => void;
  onSave: () => void;
  canSave: boolean;
  saveLabel?: string;
};

function headerCancelAction(onCancel?: () => void) {
  if (!onCancel) return undefined;
  return function HeaderCancel() {
    return <HeaderCancelButton onCancel={onCancel} label="Cancel" />;
  };
}

function headerSaveAction(onSave: () => void, canSave: boolean, label = 'Save') {
  return function HeaderSave() {
    return <HeaderSaveButton onSave={onSave} canSave={canSave} label={label} />;
  };
}

/** The bar's words in the app's face, at the bar's own size: the title beside them is Inter. */
const barLabel = { fontFamily: Face.body } as const;
const barCommit = { fontFamily: Face.bodySemiBold } as const;

/**
 * A form's two bar actions: leave on the left, commit on the right. Render it inside the screen.
 *
 * On iOS they are the navigation bar's own items ({@link Stack.Toolbar}), so the system draws them:
 * Liquid Glass and its grouping from iOS 26, the standard bar buttons before it, and a commit that
 * is visibly unavailable until there is something to save. On Android a toolbar item cannot carry
 * a word (its label is dropped), so the bar keeps the two text buttons it has always had.
 */
export function FormHeaderActions({ onCancel, onSave, canSave, saveLabel = 'Save' }: Props) {
  const theme = useTheme();
  if (!NATIVE_TOOLBAR) {
    return (
      <Stack.Screen
        options={{ headerLeft: headerCancelAction(onCancel), headerRight: headerSaveAction(onSave, canSave, saveLabel) }}
      />
    );
  }
  return (
    <>
      {onCancel ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button onPress={onCancel} style={barLabel}>
            Cancel
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          variant="done"
          onPress={onSave}
          disabled={!canSave}
          tintColor={theme.accent}
          style={barCommit}>
          {saveLabel}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  );
}

/**
 * The dismiss for a modal that has nothing to save (the three libraries, where an add commits at
 * once), for a `Stack.Screen` in a LAYOUT: left-aligned like every other modal's "Cancel", so the
 * app's sheets all close from the same place.
 *
 * Two halves, because a layout reads a screen's children as options and renders none of them: on
 * iOS the bar item is the element returned by {@link closeToolbar}, written as the screen's child;
 * on Android it is the `headerLeft` in {@link closeOptions}. Each is empty on the other platform.
 */
export function closeOptions(onClose: () => void) {
  if (NATIVE_TOOLBAR) return {};
  const close = function HeaderClose() {
    return <HeaderCancelButton onCancel={onClose} label="Close" />;
  };
  // Right to left, an Android bar gives the title no room beside a left item (react-native-screens 4.31).
  return I18nManager.isRTL ? { headerRight: close, headerBackVisible: false } : { headerLeft: close };
}

/** See {@link closeOptions}. Must be the direct child of the `Stack.Screen`: anything wrapped
 *  around a `Stack.Toolbar` there is dropped, and the button with it. */
export function closeToolbar(onClose: () => void) {
  if (!NATIVE_TOOLBAR) return null;
  return (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button onPress={onClose} style={barLabel}>
        Close
      </Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: TouchTarget, justifyContent: 'center', paddingHorizontal: Spacing.medium },
  pressed: { opacity: Pressed.dim },
});

/** The bar's dismiss. */
function HeaderCancelButton({ onCancel, label }: { onCancel: () => void; label: string }) {
  return (
    <Pressable
      onPress={onCancel}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** The bar's commit. */
function HeaderSaveButton({ onSave, canSave, label }: { onSave: () => void; canSave: boolean; label: string }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onSave}
      disabled={!canSave}
      accessibilityRole="button"
      accessibilityState={{ disabled: !canSave }}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <ThemedText type="smallBold" style={{ color: canSave ? theme.accent : theme.textDisabled }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}
