import { StyleSheet } from 'react-native';

import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/** What is worth doing about an answer: under the three, and again on the page of the one it is for. */
export function Tip({ children }: { children: string }) {
  return (
    <Surface padded contentStyle={styles.words}>
      <ThemedText type="defaultSemiBold">Worth trying</ThemedText>
      <ThemedText themeColor="textSecondary">{children}</ThemedText>
    </Surface>
  );
}

const styles = StyleSheet.create({
  words: { gap: Spacing.one },
});
