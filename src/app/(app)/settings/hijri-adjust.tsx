import { StyleSheet, View } from 'react-native';

import { FormSheet } from '@/components/form-sheet';
import { SelectablePill } from '@/components/selectable-pill';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useMinuteTick } from '@/hooks/use-minute-tick';
import { describeHijriOffset, hijriParts } from '@/lib/dates';
import { deviceLocation } from '@/lib/geo';
import { haptics } from '@/lib/haptics';
import { setPreference, usePreference } from '@/lib/preferences';
import { displayDateISO } from '@/lib/sun';

/** The offsets on offer. Beyond ±2 days no reckoning in use disagrees with Umm al-Qura. */
const OFFSETS = [-2, -1, 0, 1, 2] as const;

/**
 * The Hijri adjustment — a ±2-day shift over the tabular Umm al-Qura calendar, for a place whose
 * moonsighting runs ahead of or behind it.
 *
 * It is a real shift, not a cosmetic one: it moves the displayed date *and* the days a Hijri
 * habit falls on (the White Days, ʿĀshūrāʾ, Ramaḍān), which is the whole point — a habit for a
 * day should arrive on the day the user is actually keeping.
 *
 * The choice is verified, not guessed: today's date under each candidate is shown live beneath
 * the pills, so the user picks by recognising the date they know rather than by reasoning about
 * a sign.
 */
export default function HijriAdjustScreen() {
  const offset = usePreference('hijriOffset');
  // Preview the displayed Hijri date, which turns at Maghrib. Check-ins
  // remain keyed to the civil day even when the preview has moved on.
  const now = useMinuteTick();
  const { lat, lon } = deviceLocation();
  const parts = hijriParts(displayDateISO(now, lat, lon), offset);

  return (
    <FormSheet title="Hijri date" subtitle="Match the calendar your community keeps">
      <View style={styles.pills}>
        {OFFSETS.map((value) => (
          <SelectablePill
            key={value}
            selected={value === offset}
            label={value === 0 ? '0' : value > 0 ? `+${value}` : `−${Math.abs(value)}`}
            onPress={() => {
              if (value === offset) return;
              haptics.selection();
              setPreference('hijriOffset', value);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === offset }}
            accessibilityLabel={describeHijriOffset(value)}
            style={styles.pill}
          />
        ))}
      </View>

      <View style={styles.preview}>
        <ThemedText type="rowTitle" style={styles.centered}>
          {parts ? `Today is ${parts.day} ${parts.monthName} ${parts.year}` : 'This device has no Hijri calendar'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          {describeHijriOffset(offset)} · also moves habits scheduled on Hijri days
        </ThemedText>
      </View>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', gap: Spacing.two },
  // Always left to right: nothing in "+1" says which way it is read, and in a right-to-left
  // layout it came out as "1+".
  pill: { flex: 1, direction: 'ltr' },
  preview: { gap: Spacing.half, paddingHorizontal: Spacing.one, paddingBottom: Spacing.two },
  centered: { textAlign: 'center' },
});
