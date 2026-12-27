import { StyleSheet, View } from 'react-native';

import { FormSheet } from '@/components/form-sheet';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useHealth } from '@/hooks/use-health';
import { placeName } from '@/lib/geo';
import { usePreference } from '@/lib/preferences';

/** How the month's times are worked out, and the texts it is drawn from. */
export default function HealthAboutSheet() {
  const angle = usePreference('fajrAngle');
  const { days } = useHealth();
  const estimated = days.some((day) => day.estimated);
  const place = placeName();
  return (
    <FormSheet title="Sleep around Fajr" subtitle="Each column is one day, Maghrib to Maghrib">
      <View style={styles.block}>
        <ThemedText type="smallBold" accessibilityRole="header">
          Times
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Worked out from the sun over {place ?? 'Makkah, because your time zone names no city'}, with Fajr at {angle}°
          {estimated ? ', and by a share of the night where the sky never gets that dark' : ''}. They are estimates: for
          prayer, follow your masjid’s timetable. The city and the angle are in Settings, under Health.
        </ThemedText>
      </View>

      <View style={styles.block}>
        <ThemedText type="smallBold" accessibilityRole="header">
          Texts
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Sleep for rest, the night as a covering, the day for livelihood: Qurʾān 78:9–11.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          The last third of the night: Bukhari 1145, Muslim 758.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          The fast, from true dawn to nightfall: Qurʾān 2:187.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          The midday rest, qaylūlah: Bukhari 940.
        </ThemedText>
      </View>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.one, paddingHorizontal: Spacing.one },
});
