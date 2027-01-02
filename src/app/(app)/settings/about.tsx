import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { AppScreen } from '@/components/app-screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { SocialLinks } from '@/components/social-links';
import { ThemedText } from '@/components/themed-text';
import { APP_NAME } from '@/constants/app';
import { Links } from '@/constants/links';
import { Pressed, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { openBrowser } from '@/lib/browser';

/** What the app is and who makes it: what changed, the documents, where it lives online, its version, and the
 *  maker's one quiet line. */
export default function AboutScreen() {
  const theme = useTheme();
  const router = useRouter();
  // The app is versioned by the moon: `expoConfig.version` is the Umm al-Qura date it shipped on
  // (`YYYY.MM.DD`, a Hijri date that also happens to be valid SemVer) — already a Hijri date, so
  // we show the triple as-is rather than humanising it twice.
  const version = Constants.expoConfig?.version ?? '—';

  return (
    <AppScreen contentStyle={styles.content}>
      <SettingsSection>
        <SettingsRow icon="clock" label="Changelog" onPress={() => router.navigate('/settings/changelog')} showChevron />
        <SettingsRow icon="privacy" label="Privacy policy" onPress={() => openBrowser(Links.privacy)} showChevron />
        <SettingsRow icon="document" label="Terms of service" onPress={() => openBrowser(Links.terms)} showChevron />
      </SettingsSection>

      <View style={styles.footer}>
        <SocialLinks style={styles.social} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.footerText}>
          {APP_NAME} · {version}
        </ThemedText>
        <Pressable
          onPress={() => openBrowser(Links.maker)}
          accessibilityRole="link"
          accessibilityLabel="Made by Yunus Andreasson, opens andreassonphoto.com"
          style={({ pressed }) => [styles.maker, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.footerText}>
            Made by Yunus Andreasson
          </ThemedText>
          <AppIcon name="openInNew" size={13} color={theme.textSecondary} />
        </Pressable>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.four },
  footer: { alignItems: 'center', gap: Spacing.half, paddingTop: Spacing.two },
  // A little air below the social row so it doesn't crowd the version line beneath it.
  social: { marginBottom: Spacing.two },
  footerText: { textAlign: 'center' },
  maker: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  pressed: { opacity: Pressed.dim },
});
