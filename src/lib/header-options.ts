import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform } from 'react-native';

import { Typography } from '@/constants/theme';

/** Whether this build runs the Liquid Glass design — iOS 26 and up. A native constant, read once. */
const LIQUID_GLASS = isLiquidGlassAvailable();

/**
 * Whether a header's buttons are the navigation bar's own items (`Stack.Toolbar`) rather than
 * views placed in it. iOS only: there the system draws them, in Liquid Glass from iOS 26. An
 * Android toolbar item takes an image and no label, and the app's glyphs are a font.
 */
export const NATIVE_TOOLBAR = Platform.OS === 'ios';

/**
 * Options for a sky-backed screen, so the stack's fixed sky (painted by `SkyStack`) shows
 * through it: a transparent content background. The screen's scroll view must also be
 * transparent (AppScreen `transparent`, or a transparent list) — and stays the screen's first
 * descendant, so the native large title still collapses on scroll.
 */
export const transparentScreen = {
  contentStyle: { backgroundColor: 'transparent' },
  // Android's compact header is otherwise tinted opaque (stackHeaderOptions), capping the
  // fixed sky with a hard seam right where the overhead glow is richest; a sky-backed root
  // lets the sky continue behind the bar instead — the parity of iOS's at-rest transparent
  // large-title bar. On Android the header stays in-flow (NOT headerTransparent), so content
  // still starts below the bar and no manual insets appear. Scoped here — not in
  // stackHeaderOptions — so pushed opaque screens keep their themed bar seam-free.
  ...(Platform.OS === 'android' ? { headerStyle: { backgroundColor: 'transparent' } } : null),
};

/**
 * Native-Stack header options, themed per platform.
 *
 * iOS keeps the system's translucent (glass) large-title bar, which auto-adapts
 * to light/dark — so we set no background there. Leaving it unset is also what lets
 * expo-router (SDK 58+) float the bar over the content on iOS 26+ (Liquid Glass): the
 * screen runs up under it, and each root scroll view's `contentInsetAdjustmentBehavior=
 * "automatic"` keeps the first row clear of it. A screen whose content slides under the bar
 * pins `headerTransparent: false` for itself. Android has no glass header and
 * react-navigation otherwise paints a light header even in dark mode, so we tint
 * it to match the app's theme. `headerShadowVisible: false` drops the hairline
 * separator on both.
 */
export function stackHeaderOptions(theme: { background: string; text: string }) {
  return {
    headerShadowVisible: false,
    // Theme the screen background so push/modal transitions never flash the
    // navigator's default (white) behind the app.
    contentStyle: { backgroundColor: theme.background },
    // Keep native title metrics on iOS, including space-aware back labels.
    headerTitleStyle: { ...Typography.navigation, color: theme.text },
    headerLargeTitleStyle: Typography.navigationLarge,
    ...(Platform.OS === 'android'
      ? {
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
        }
      : null),
  };
}

/**
 * Native-Stack options for a modal sheet. iOS modals don't get the glass large-title
 * treatment, so their nav bar renders white in dark mode unless explicitly tinted — so we
 * theme it here. Shared by every modal route (the editors, the libraries, Progress).
 */
export function modalHeaderOptions(theme: { background: string; text: string }) {
  return {
    presentation: 'modal' as const,
    // iOS raises a modal by itself. Android draws it as a full screen with the stack's own sideways
    // move, which reads as a step deeper; it comes up from the bottom there too, and goes back down.
    ...(Platform.OS === 'android' ? { animation: 'slide_from_bottom' as const } : null),
    // Centred on Android too (iOS centres it already), so a modal's title never crowds the Close
    // or Cancel beside it — said once here rather than by each editor that remembered to.
    headerTitleAlign: 'center' as const,
    headerStyle: { backgroundColor: theme.background },
    headerTintColor: theme.text,
    // Same title voice as stackHeaderOptions' compact bar.
    headerTitleStyle: { ...Typography.navigation, color: theme.text },
  };
}

/**
 * Native-Stack options for a bottom sheet sized to its content — the compact sheet-of-rows
 * idiom (the add menu, add-to-stack, an act's or a stack's options, the day picker, Settings'
 * pickers). No nav bar: the sheet carries its own title and its own ✕ (`FormSheet`); the grabber
 * or a swipe-down dismisses it too.
 */
export function formSheetOptions(theme: { background: string }) {
  return {
    presentation: 'formSheet' as const,
    headerShown: false,
    sheetAllowedDetents: 'fitToContents' as const,
    sheetGrabberVisible: true,
    // iOS 26 draws a sheet's corner concentric with the display's own, and pinning 24 there swapped
    // it for a tighter, flatter one on every sheet in the app. Elsewhere (Android, iOS before 26)
    // 24 is the sheet's corner; left unset, react-native-screens uses the system's.
    ...(LIQUID_GLASS ? null : { sheetCornerRadius: 24 }),
    contentStyle: { backgroundColor: theme.background },
  };
}
