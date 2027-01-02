import { Stack, useRouter } from 'expo-router';

import { closeOptions, closeToolbar } from '@/components/form-header-actions';
import { SkyStack } from '@/components/sky-stack';
import { useTheme } from '@/hooks/use-theme';
import { formSheetOptions, transparentScreen } from '@/lib/header-options';

// A screen opened straight from a link still gets Settings' own root under it, so its back/close
// always has somewhere to land.
export const unstable_settings = { anchor: 'index' };

/** Settings' own native Stack, raised over the day as a modal (see the app layout). Its root closes
 *  from the left with the title centred, like every other modal. */
export default function SettingsStackLayout() {
  const theme = useTheme();
  const router = useRouter();
  const close = () => router.back();
  return (
    <SkyStack>
      <Stack.Screen
        name="index"
        options={{ ...transparentScreen, title: 'Settings', headerTitleAlign: 'center', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* Who is signed in and everything done to the account, and what the app is: each one row down
          from the root. Plain pushed screens over the themed background. */}
      <Stack.Screen name="account" options={{ title: 'Account' }} />
      <Stack.Screen name="about" options={{ title: 'About' }} />
      <Stack.Screen name="changelog" options={{ title: 'Changelog' }} />
      {/* Pushed sub-screen; title + Save live in the screen's own <Stack.Screen>. Stays opaque
          (no transparentScreen) — a plain form over the themed background. */}
      <Stack.Screen name="change-password" options={{ title: 'Change password' }} />
      {/* The two guides — the app's method, where you go looking for it rather than only where
          you'd act on it. Registered here as well as over the day, so back from one returns to
          Settings. Plain pushed screens: each carries a photograph and four
          sections, and each sets its own title from the guide data. */}
      <Stack.Screen name="stacking-info" />
      <Stack.Screen name="exchange-info" />
      {/* The setting that needs more than a switch: a compact picker over one value, so it's a
          sheet rather than a pushed screen — the list stays one level deep. */}
      <Stack.Screen name="widgets" options={formSheetOptions(theme)} />
      <Stack.Screen name="hijri-adjust" options={formSheetOptions(theme)} />
      {/* Explains the four lunar updates before the OS prompt — see the screen's own note on
          why the ask is primed rather than fired straight from the switch. */}
      <Stack.Screen name="lunar-updates" options={formSheetOptions(theme)} />
      {/* The account photo's two verbs, behind Account's photo row — a sheet for the same reason the
          pickers above are one: it is a short menu over one thing. */}
      <Stack.Screen name="photo" options={formSheetOptions(theme)} />
    </SkyStack>
  );
}
