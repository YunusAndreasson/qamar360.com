import { Platform, StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/app-screen';
import { ThemedText } from '@/components/themed-text';
import changelog from '@/constants/changelog.json';
import { Spacing } from '@/constants/theme';
import { changelogFor } from '@/lib/changelog';

/** What changed, version by version. Bundled with the app, so it reads offline. */
export default function ChangelogScreen() {
  return (
    <AppScreen contentStyle={styles.content}>
      {changelogFor(changelog, Platform.OS).map(({ version, month, notes }) => (
        <View key={version} style={styles.entry}>
          <View>
            <ThemedText type="heading" accessibilityRole="header">
              {version}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {month}
            </ThemedText>
          </View>
          {notes.map((note) => (
            <View key={note} style={styles.note} accessible accessibilityLabel={note}>
              <ThemedText themeColor="textSecondary">•</ThemedText>
              <ThemedText style={styles.text}>{note}</ThemedText>
            </View>
          ))}
        </View>
      ))}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.four },
  entry: { gap: Spacing.two },
  note: { flexDirection: 'row', gap: Spacing.two },
  text: { flex: 1 },
});
