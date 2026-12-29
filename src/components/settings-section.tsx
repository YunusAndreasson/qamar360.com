import { StyleSheet, View } from 'react-native';

import { SectionLabel } from '@/components/section-label';
import { SeparatedRows } from '@/components/separated-rows';
import { Surface } from '@/components/surface';
import { Spacing } from '@/constants/theme';

import type { ReactNode } from 'react';

type Props = {
  /** Uppercase group label shown above the card. */
  title?: string;
  children: ReactNode;
};

/**
 * A labelled, rounded group of {@link SettingsRow}s — the inset-grouped-list idiom used by
 * Notion/Linear/iOS Settings. Falsy children are dropped so conditional rows don't leave
 * stray dividers. Shares the card surface with {@link StatCard}, and the row/rule rule with every
 * other grouped card in the app ({@link SeparatedRows}).
 *
 * Unlike {@link CardSection} — the day's version of the same idea — this one has no horizontal
 * inset of its own: it lives inside `AppScreen`'s padded content, which has already supplied one.
 */
export function SettingsSection({ title, children }: Props) {
  return (
    <View style={styles.wrap}>
      {title ? <SectionLabel>{title}</SectionLabel> : null}
      <Surface>
        <SeparatedRows>{children}</SeparatedRows>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
});
