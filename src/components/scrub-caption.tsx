import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';

/** The reading under a finger, in the line a graph's caption rests in: when, then what. */
export function ScrubCaption({ when, what }: { when: string; what: string }) {
  return (
    <>
      <ThemedText type="small" themeColor="textSecondary">
        {when}
      </ThemedText>
      <ThemedText type="defaultSemiBold" numberOfLines={1} style={styles.what}>
        {what}
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  what: { flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
