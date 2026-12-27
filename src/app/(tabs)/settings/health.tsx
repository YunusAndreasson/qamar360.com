import { useRouter } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';

import { AppScreen } from '@/components/app-screen';
import { SettingsMenuRow } from '@/components/settings-menu-row';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { useToast } from '@/components/toast';
import { Spacing } from '@/constants/theme';
import { zoneName } from '@/lib/geo';
import { health } from '@/lib/health';
import type { FajrAngle } from '@/lib/islamic-day';
import { setPreference, usePreference } from '@/lib/preferences';

/** The angles in wide use, each with the body or the country known for it. MWL is the Muslim World
 *  League, and is how it is written in every prayer app that has this choice. */
const ANGLES: readonly { value: `${FajrAngle}`; label: string }[] = [
  { value: '15', label: '15° (ISNA)' },
  { value: '18', label: '18° (MWL)' },
  { value: '18.5', label: '18.5° (Makkah)' },
  { value: '19.5', label: '19.5° (Egypt)' },
];

/** What the Health tab's days are worked out from, and the way to what it may read. */
export default function HealthSettingsScreen() {
  const router = useRouter();
  const toast = useToast();
  const angle = usePreference('fajrAngle');
  const place = usePreference('city')?.name ?? zoneName();
  return (
    <AppScreen contentStyle={styles.content}>
      <SettingsSection
        title="Times"
        footer="Estimates from the sun, for the days in Health. For prayer, follow your masjid’s timetable. The city also places the night sky, and stays on this phone.">
        <SettingsRow
          icon="city"
          label="City"
          value={place ?? 'Not set'}
          onPress={() => router.navigate('/settings/city')}
          showChevron
        />
        <SettingsMenuRow
          icon="dawn"
          label="Fajr"
          options={ANGLES}
          value={`${angle}`}
          onChange={(value) => setPreference('fajrAngle', Number(value) as FajrAngle)}
        />
      </SettingsSection>
      {health ? (
        <SettingsSection
          title="Apple Health"
          footer="To choose what Qamar360 can read, tap your picture in the Health app, then Apps. What it reads is never saved or uploaded.">
          <SettingsRow
            icon="health"
            label="Open the Health app"
            onPress={() =>
              void Linking.openURL('x-apple-health://').catch(() => toast.show('Could not open Health.', 'danger'))
            }
            showChevron
          />
        </SettingsSection>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.four },
});
