import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { MoonPhase } from '@/components/moon-phase';
import { OrbitMark } from '@/components/orbit-mark';
import { ThemedText } from '@/components/themed-text';
import { ListPressDelay } from '@/constants/motion';
import { Pressed, Spacing, TouchTarget } from '@/constants/theme';
import { useDayRecord } from '@/hooks/use-day-record';
import { useHabits } from '@/hooks/use-habits';
import { useTheme } from '@/hooks/use-theme';
import { hijriMonthRange, hijriParts } from '@/lib/dates';
import { moonIllumination } from '@/lib/moon';
import { usePreference } from '@/lib/preferences';
import { computeMonthSummary, toDegrees } from '@/lib/progress';

const ORBIT = 40;
const STROKE = 3;
const MOON = 26;

/**
 * The month over the week: its orbit with tonight's moon inside, and its name. The way in to
 * Progress.
 *
 * It is the Progress hero at the size of a row, so what you tick below is seen filling the month
 * before you have gone anywhere, and it reads the same record the week bar does. No figure and no
 * line under the name: the orbit is the reading, and the page behind the row has the rest.
 *
 * It always stands for the month that is running, like the page it opens, whichever day is in view.
 */
export function MonthRow() {
  const theme = useTheme();
  const router = useRouter();
  const { habits, today } = useHabits();
  const { byDay } = useDayRecord();
  const offset = usePreference('hijriOffset');
  const parts = hijriParts(today, offset);
  const range = hijriMonthRange(today);
  // No Islamic calendar in this runtime: there is no month to draw.
  if (!parts || !range) return null;
  const month = byDay ? computeMonthSummary(habits, [...byDay.values()].flat(), today) : null;
  const rate = month?.thisRate ?? 0;
  const degrees = toDegrees(rate);
  const { illumination, waxing } = moonIllumination(parts.day, range.length);
  return (
    <Pressable
      onPress={() => router.navigate('/habits/progress')}
      unstable_pressDelay={ListPressDelay}
      accessibilityRole="button"
      accessibilityLabel={`${parts.monthName}, ${month ? `${degrees} of 360 degrees kept` : 'progress'}`}
      accessibilityHint="Opens Progress"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.orbit}>
        <OrbitMark rate={rate} kept={degrees >= 360} size={ORBIT} strokeWidth={STROKE} animate />
        <View style={styles.moon}>
          <MoonPhase illumination={illumination} waxing={waxing} size={MOON} rim />
        </View>
      </View>
      <ThemedText type="rowHeading">{parts.monthName}</ThemedText>
      <AppIcon name="chevronRight" size={16} color={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Only as wide as what it says: the chevron belongs to the name, and the row is a way in, not a card.
  row: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: Spacing.two, minHeight: TouchTarget, paddingRight: Spacing.two },
  pressed: { opacity: Pressed.dim },
  orbit: { width: ORBIT, height: ORBIT, marginRight: Spacing.one },
  moon: { position: 'absolute', top: (ORBIT - MOON) / 2, left: (ORBIT - MOON) / 2 },
});
