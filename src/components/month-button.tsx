import { useRouter } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';

import { MoonPhase } from '@/components/moon-phase';
import { OrbitMark } from '@/components/orbit-mark';
import { PressableScale } from '@/components/pressable-scale';
import { Scale } from '@/constants/motion';
import { TouchTarget } from '@/constants/theme';
import { useDayRecord } from '@/hooks/use-day-record';
import { useHabits } from '@/hooks/use-habits';
import { hijriParts } from '@/lib/dates';
import { phaseOn } from '@/lib/lunar-phase';
import { usePreference } from '@/lib/preferences';
import { computeMonthSummary, toDegrees } from '@/lib/progress';

const ORBIT = 34;
const STROKE = 3;
/** Leaves 4pt of sky inside the orbit, so a full moon in a closed one stays two things. */
const MOON = 20;

/**
 * The month, in the header of Habits: its orbit with tonight's moon inside. The way in to Progress.
 *
 * It is the Progress hero at the size of a button, so what you tick below is seen filling the month
 * before you have gone anywhere, and it reads the same record the week bar does. It is the screen's
 * one moon: the days below carry their number in the moon's month, and this is that month's face.
 *
 * It always stands for the month that is running, like the page it opens, whichever day is in view.
 */
export function MonthButton() {
  const router = useRouter();
  const { habits, today } = useHabits();
  const { byDay } = useDayRecord();
  const offset = usePreference('hijriOffset');
  const month = byDay ? computeMonthSummary(habits, [...byDay.values()].flat(), today) : null;
  const rate = month?.thisRate ?? 0;
  const degrees = toDegrees(rate);
  const { illumination, waxing } = phaseOn(today, offset);
  // The name isn't drawn, so it is said. Without an Islamic calendar there is none, and this is
  // still the only door to Progress.
  const name = hijriParts(today, offset)?.monthName;
  return (
    <PressableScale
      onPress={() => router.navigate('/habits/progress')}
      scaleTo={Scale.glyph}
      accessibilityRole="button"
      accessibilityLabel={['Progress', name, month ? `${degrees} of 360 degrees kept` : null].filter(Boolean).join(', ')}
      style={styles.target}>
      <View style={styles.orbit}>
        <OrbitMark rate={rate} kept={degrees >= 360} size={ORBIT} strokeWidth={STROKE} animate />
        <View style={styles.moon}>
          <MoonPhase illumination={illumination} waxing={waxing} size={MOON} rim />
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  target: {
    width: TouchTarget,
    height: TouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    // Android sets the button on the gutter; this sets the orbit on it, over the cards' own edge.
    // On iOS the bar places its items itself.
    marginLeft: Platform.OS === 'ios' ? 0 : (ORBIT - TouchTarget) / 2,
  },
  orbit: { width: ORBIT, height: ORBIT },
  moon: { position: 'absolute', top: (ORBIT - MOON) / 2, left: (ORBIT - MOON) / 2 },
});
