import { Stack } from 'expo-router';

import { TabStack } from '@/components/tab-stack';
import { useAuth } from '@/hooks/use-auth';
import { HealthProvider } from '@/hooks/use-health';
import { useTheme } from '@/hooks/use-theme';
import { formSheetOptions, transparentScreen } from '@/lib/header-options';
import { usePreference } from '@/lib/preferences';

// A screen opened straight from a link still gets the tab's root under it.
export const unstable_settings = { anchor: 'index' };

/** The Health tab's native Stack over the shared fixed sky: three answers, then what is
 *  behind one of them, or the month and one of its days. */
export default function HealthStackLayout() {
  const theme = useTheme();
  const { user } = useAuth();
  const hijriOffset = usePreference('hijriOffset');
  return (
    <HealthProvider key={`${user?.id}|${hijriOffset}`}>
      <TabStack stars={false}>
        <Stack.Screen name="index" options={{ ...transparentScreen, title: 'Health', headerLargeTitleEnabled: true }} />
        <Stack.Screen name="heart" options={{ ...transparentScreen, title: 'Heart' }} />
        <Stack.Screen name="sleep" options={{ ...transparentScreen, title: 'Sleep' }} />
        <Stack.Screen name="fitness" options={{ ...transparentScreen, title: 'Fitness' }} />
        <Stack.Screen name="month" options={{ ...transparentScreen, title: 'Sleep around Fajr' }} />
        {/* One day of the month, close enough to read. */}
        <Stack.Screen name="day" options={formSheetOptions(theme)} />
        {/* What the picture's marks are, how its times are worked out, and the texts behind it. */}
        <Stack.Screen name="about" options={formSheetOptions(theme)} />
      </TabStack>
    </HealthProvider>
  );
}
