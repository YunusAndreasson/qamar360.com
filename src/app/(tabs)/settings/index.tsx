import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Linking, StyleSheet } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { AppScreen } from '@/components/app-screen';
import { Avatar } from '@/components/avatar';
import { SettingsMenuRow } from '@/components/settings-menu-row';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { useToast } from '@/components/toast';
import { APP_NAME } from '@/constants/app';
import { Links } from '@/constants/links';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useAvatar } from '@/hooks/use-avatar';
import { useNotificationPermission } from '@/hooks/use-notification-permission';
import { openBrowser } from '@/lib/browser';
import { describeHijriOffset, todayLocalISO } from '@/lib/dates';
import { deviceLocation } from '@/lib/geo';
import { describeUser } from '@/lib/identity';
import { planLunarFires } from '@/lib/lunar-schedule';
import { lunarUpdateCopy } from '@/lib/lunar-update';
import { notificationsAvailable, setLunarUpdates } from '@/lib/notifications';
import { setPreference, usePreference, type ThemePreference } from '@/lib/preferences';

const APPEARANCES: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/**
 * Settings: who you are, the app, how it feels, and help. A new setting has to earn a row here;
 * what is done to the account lives in Account, and what is read once if at all in About.
 *
 * Every preference defaults to the behaviour the app shipped with, so a user who never opens this
 * screen has made no choices, and one who does can undo any of them. A line under a row is for a
 * state its control can't show, never for what the setting does.
 */
export default function SettingsScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const avatar = useAvatar();
  const { name, email, monogram } = describeUser(user);

  const appearance = usePreference('appearance');
  const hijriOffset = usePreference('hijriOffset');
  const hapticsOn = usePreference('haptics');
  const celebrateDay = usePreference('celebrateDay');
  const skyMotion = usePreference('skyMotion');
  const reduceMotion = useReducedMotion();

  // Two facts, one switch: what the user wants, and whether the phone allows it. On means the
  // updates will arrive, so a permission that is missing shows as off, whatever the preference says.
  // They used to be two rows, and a switch reading on could stand over "Blocked".
  const lunarWanted = usePreference('lunarUpdates');
  const permission = useNotificationPermission();
  const lunarOn = lunarWanted && (permission === 'granted' || permission === null);

  // The next update, named by the same generator that will actually send it, so this line can't
  // drift from what arrives. No figure is shown: that needs a progress fetch, and Progress has
  // it for anyone who wants the number.
  const nextUpdate = useMemo(() => {
    if (!lunarWanted || permission !== 'granted') return null;
    const { lat, lon } = deviceLocation();
    const [fire] = planLunarFires(todayLocalISO(), lat, lon);
    return fire ? lunarUpdateCopy(fire, null).title : null;
  }, [lunarWanted, permission]);

  const onToggleLunarUpdates = (on: boolean) => {
    // Turning the feature on is where the OS prompt is earned, so while it can still be asked it
    // goes through the sheet that says what the four nights are. That sheet sets the preference.
    if (on && permission === 'askable') {
      router.navigate('/settings/lunar-updates');
      return;
    }
    setLunarUpdates(on);
    // Refused before: only the phone's settings can allow it now. The preference is already set, so
    // the updates start, and this switch reads on, as soon as they do.
    if (on && permission === 'blocked') {
      Alert.alert('Notifications are off', 'Turn on notifications in system settings to get your lunar updates.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open settings', onPress: () => void Linking.openSettings() },
      ]);
    }
  };

  const rate = Links.rate;

  return (
    <AppScreen transparent contentStyle={styles.content}>
      <SettingsSection>
        <SettingsRow
          leading={<Avatar url={avatar.url} cacheKey={avatar.path} monogram={monogram} />}
          label={name}
          sublabel={email || undefined}
          accessibilityLabel={['Account', name, email].filter(Boolean).join(', ')}
          onPress={() => router.navigate('/settings/account')}
          showChevron
        />
      </SettingsSection>

      <SettingsSection title="App">
        <SettingsMenuRow
          icon="appearanceAuto"
          label="Appearance"
          options={APPEARANCES}
          value={appearance}
          onChange={(value) => setPreference('appearance', value)}
        />
        {/* A sheet, not a menu: the choice is made by recognising today's date under each. */}
        <SettingsRow
          icon="calendar"
          label="Hijri date"
          value={describeHijriOffset(hijriOffset)}
          onPress={() => router.navigate('/settings/hijri-adjust')}
          showChevron
        />
        <SettingsRow icon="health" label="Health" onPress={() => router.navigate('/settings/health')} showChevron />
        {/* The app's only notifications: four a month, at the quarters of the moon. */}
        {notificationsAvailable ? (
          <SettingsRow
            icon="moon"
            label="Lunar updates"
            sublabel={
              lunarWanted && permission === 'blocked'
                ? 'Blocked in system settings'
                : nextUpdate
                  ? `Next: ${nextUpdate}`
                  : 'Four nights a lunar month'
            }
            switchValue={lunarOn}
            onSwitchChange={onToggleLunarUpdates}
          />
        ) : (
          <SettingsRow icon="notificationsOff" label="Lunar updates" value="Unavailable" />
        )}
        <SettingsRow icon="widgets" label="Widgets" onPress={() => router.navigate('/settings/widgets')} showChevron />
      </SettingsSection>

      {/* The app's own texture. Turning one off is a preference for quiet, never a loss of function. */}
      <SettingsSection title="Feel">
        <SettingsRow
          icon="vibration"
          label="Haptics"
          switchValue={hapticsOn}
          onSwitchChange={(value) => setPreference('haptics', value)}
        />
        <SettingsRow
          icon="celebrate"
          label="Celebrate finishing the day"
          switchValue={celebrateDay}
          onSwitchChange={(value) => setPreference('celebrateDay', value)}
        />
        <SettingsRow
          icon="sparkle"
          label="Sky motion"
          // The phone's own setting outranks this one (`useSkyMotion`), and only then is it news.
          sublabel={reduceMotion && skyMotion ? 'Paused: your phone reduces motion' : undefined}
          switchValue={skyMotion}
          onSwitchChange={(value) => setPreference('skyMotion', value)}
        />
      </SettingsSection>

      {/* The two guides also open from the library each one explains; this is where they are found
          when you are not in the middle of adding anything. */}
      <SettingsSection title="Help">
        <SettingsRow
          icon="stack"
          label="Habit stacking"
          onPress={() => router.navigate('/settings/stacking-info')}
          showChevron
        />
        <SettingsRow
          icon="exchange"
          label="Exchanges"
          onPress={() => router.navigate('/settings/exchange-info')}
          showChevron
        />
        <SettingsRow icon="help" label="Support" onPress={() => openBrowser(Links.support)} showChevron />
        {rate ? (
          <SettingsRow
            icon="star"
            label={`Rate ${APP_NAME}`}
            onPress={() =>
              void Linking.openURL(rate).catch(() => toast.show('Could not open the store.', 'danger'))
            }
            showChevron
          />
        ) : null}
        <SettingsRow
          icon="info"
          label={`About ${APP_NAME}`}
          onPress={() => router.navigate('/settings/about')}
          showChevron
        />
      </SettingsSection>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.four },
});
