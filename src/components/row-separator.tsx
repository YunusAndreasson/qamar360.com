import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The inset hairline between rows of a grouped-list card — hung past the leading padding so it
 * reads as the iOS inset-grouped rule (not a full-bleed cut). Shared by {@link SettingsSection}
 * and the stack card's member list so the divider stays one rule across every grouped list.
 */
export function RowSeparator({ inset = false }: { /** Hung from both edges, for rows that stand on the page and not in a card. */ inset?: boolean }) {
  const theme = useTheme();
  return <View style={[styles.divider, inset && styles.inset, { backgroundColor: theme.border }]} />;
}

const styles = StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, marginLeft: Spacing.three },
  inset: { marginRight: Spacing.three },
});
