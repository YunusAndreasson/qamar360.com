import { Platform, StyleSheet, View } from 'react-native';

import { FormSheet } from '@/components/form-sheet';
import { LargeMoon } from '@/components/moon-body';
import { OrbitMark } from '@/components/orbit-mark';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { samples, type Kind } from '@/widgets/card';

const descriptions = {
  moon: 'Hijri date, phase and White Days',
  today: 'Practices and to-dos left',
  orbit: 'Degrees kept this month',
};

export default function WidgetsSheet() {
  return (
    <FormSheet title="Widgets" subtitle={Platform.OS === 'ios'
      ? 'Touch and hold the Home Screen, tap Edit, then Add Widget. Search for Qamar360.'
      : 'Touch and hold an empty space on the Home screen. Choose Widgets, then find Qamar360.'}>
      {(['moon', 'today', 'orbit'] as Kind[]).map(kind => (
        <Surface key={kind} padded contentStyle={styles.row}>
          <View style={styles.art}>
            {kind !== 'moon' ? <OrbitMark size={64} strokeWidth={4} rate={kind === 'today' ? 0.6 : 168 / 360} /> : null}
            {kind !== 'today' ? (
              <View style={styles.moon}>
                <LargeMoon illumination={kind === 'moon' ? 0.27 : 1} waxing size={kind === 'moon' ? 58 : 46} />
              </View>
            ) : null}
          </View>
          <View style={styles.copy}>
            <ThemedText type="rowTitle">{kind === 'today' ? 'Today' : kind === 'moon' ? 'Moon' : 'Orbit'}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{descriptions[kind]}</ThemedText>
          </View>
          <ThemedText type="smallCompactBold" themeColor="accent">{samples[kind].value}</ThemedText>
        </Surface>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        {Platform.OS === 'ios'
          ? 'For the Lock Screen, touch and hold it, choose Customize, then tap the widget area.'
          : 'The date shows when the widget was updated. Open Qamar360 to refresh it.'}
      </ThemedText>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  art: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  moon: { position: 'absolute' },
  copy: { flex: 1, gap: Spacing.half },
});
