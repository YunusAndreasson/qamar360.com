import { StyleSheet, View } from 'react-native';

import { ORBIT_GLYPH, ORBIT_GLYPH_STROKE, ORBIT_GLYPH_TEXT_SCALE, OrbitMark } from '@/components/orbit-mark';
import { ThemedText } from '@/components/themed-text';
import { DenseLabelScale, FontWeight } from '@/constants/theme';
import { DATE_LOCALE, JUMUAH, WEEKDAY_NAMES, hijriParts } from '@/lib/dates';
import { phaseOn } from '@/lib/lunar-phase';
import { formatDegrees } from '@/lib/progress-format';

/**
 * One day as Today's week bar draws it: its day of the Hijri month inside its orbit.
 *
 * The number is the Hijri day, not the Gregorian date: the app reckons in the moon's month, and the
 * number is the phase (the 14th is a nearly full moon), so the day draws no moon of its own. The
 * month's, in the header, is the only one. Where the runtime has no Islamic calendar it falls back
 * to the Gregorian date, so a day is never blank.
 *
 * The orbit is the day's own completion, drawn the way Progress draws the month ({@link OrbitMark}):
 * blue as far as it was kept, closed and warm when it was kept in full, absent when the day asked
 * for nothing.
 *
 * `ahead` is a day still to come: an empty orbit, the day it will be. `animate` belongs to the day
 * being worked on, whose orbit fills as its acts are ticked.
 */
export function DayMark({
  iso,
  rate,
  ahead = false,
  isToday,
  selected,
  animate = false,
  hijriOffset,
}: {
  iso: string;
  /** The day's completion (see `useDayRecord`): 0–1, `null` for nothing asked, `undefined` unknown. */
  rate: number | null | undefined;
  ahead?: boolean;
  isToday: boolean;
  selected: boolean;
  animate?: boolean;
  hijriOffset: number;
}) {
  const day = hijriParts(iso, hijriOffset)?.day ?? Number(iso.slice(8));
  return (
    <View style={styles.orbit}>
      <View style={StyleSheet.absoluteFill}>
        <OrbitMark
          rate={rate ?? null}
          size={ORBIT_GLYPH}
          strokeWidth={ORBIT_GLYPH_STROKE}
          groove={ahead || (rate !== null && rate !== undefined)}
          animate={animate}
        />
      </View>
      {/* Today's number in the accent, the way every calendar marks it. */}
      <ThemedText
        type={selected ? 'smallCompactBold' : 'smallCompact'}
        themeColor={isToday ? 'accent' : 'text'}
        maxFontSizeMultiplier={ORBIT_GLYPH_TEXT_SCALE}>
        {day}
      </ThemedText>
    </View>
  );
}

/**
 * A weekday's name over its column: short, in the week's order, Saturday to Jumuʿah.
 *
 * Jumuʿah stands in the primary ink where the other days are secondary: the week runs toward it and
 * closes on it, and it is the one day of the seven the app's week is built around. Weight and ink
 * only, no colour of its own: the accent already means today, and the warm gold means kept.
 */
export function WeekdayLabel({ weekday, isToday = false }: { weekday: number; isToday?: boolean }) {
  const jumuah = weekday === JUMUAH;
  return (
    <ThemedText
      type="smallCompact"
      themeColor={isToday ? 'accent' : jumuah ? 'text' : 'textSecondary'}
      maxFontSizeMultiplier={DenseLabelScale}
      style={(isToday || jumuah) && styles.strong}>
      {WEEKDAY_NAMES[weekday]?.slice(0, 3)}
    </ThemedText>
  );
}

/**
 * What a screen reader says for a day: which day, its Hijri date and moon, and how much of it was
 * kept, in the order a sighted reader takes them in.
 */
export function dayAccessibilityLabel(
  iso: string,
  { today, rate, hijriOffset }: { today: string; rate: number | null | undefined; hijriOffset: number },
): string {
  const date = new Date(`${iso}T12:00:00`).toLocaleDateString(DATE_LOCALE, { weekday: 'long', month: 'long', day: 'numeric' });
  const hijri = hijriParts(iso, hijriOffset);
  const kept =
    rate === undefined ? null : rate === null ? 'nothing due' : rate >= 1 ? 'kept in full' : `${formatDegrees(rate)} kept`;
  return [iso === today ? 'Today' : null, date, hijri ? `${hijri.day} ${hijri.monthName}` : null, phaseOn(iso, hijriOffset).label, kept]
    .filter(Boolean)
    .join(', ');
}

const styles = StyleSheet.create({
  orbit: { width: ORBIT_GLYPH, height: ORBIT_GLYPH, alignItems: 'center', justifyContent: 'center' },
  strong: { fontWeight: FontWeight.semibold },
});
