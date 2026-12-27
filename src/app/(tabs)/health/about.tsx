import { StyleSheet, View } from 'react-native';

import { FormSheet } from '@/components/form-sheet';
import { ThemedText } from '@/components/themed-text';
import { Horizon } from '@/constants/horizon';
import { Spacing } from '@/constants/theme';
import { useHealth } from '@/hooks/use-health';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';
import { placeName } from '@/lib/geo';
import { usePreference } from '@/lib/preferences';

/**
 * What the month's marks are, how its times are worked out, and the texts it is drawn from.
 *
 * The picture itself carries none of this. A gold mark means the same thing every day, so it is
 * said once, here.
 */
export default function HealthAboutSheet() {
  const theme = useTheme();
  const colors = Horizon[useEffectiveScheme()];
  const angle = usePreference('fajrAngle');
  const { days } = useHealth();
  const estimated = days.some((day) => day.estimated);
  const place = placeName();
  return (
    <FormSheet title="Your days, from Fajr" subtitle="Each column is one day, Maghrib to Maghrib">
      <View style={styles.rows}>
        <Mark swatch={<View style={[styles.bar, { backgroundColor: colors.asleep[1] }]} />}>Asleep</Mark>
        <Mark swatch={<View style={[styles.thread, { backgroundColor: colors.up }]} />}>Up and about, from your steps</Mark>
        <Mark swatch={<View style={[styles.wake, { backgroundColor: theme.complete }]} />}>
          Up in the night for a prayer or fast you ticked
        </Mark>
        <Mark swatch={<View style={[styles.thread, { backgroundColor: theme.complete }]} />}>A fast you ticked, dawn to Maghrib</Mark>
      </View>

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

function Mark({ swatch, children }: { swatch: React.ReactNode; children: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.swatch}>{swatch}</View>
      <ThemedText type="rowTitle" style={styles.words}>
        {children}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: Spacing.medium, paddingHorizontal: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  words: { flex: 1 },
  swatch: { width: 20, height: 24, alignItems: 'center', justifyContent: 'center' },
  bar: { width: 7, height: 24, borderRadius: 3.5 },
  thread: { width: 2, height: 24, borderRadius: 1 },
  wake: { width: 7, height: 6 },
  block: { gap: Spacing.one, paddingHorizontal: Spacing.one },
});
