import { useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { AppScreen } from '@/components/app-screen';
import { CrescentScene } from '@/components/crescent-scene';
import { EmptyState } from '@/components/empty-state';
import { SectionLabel } from '@/components/section-label';
import { Segmented } from '@/components/segmented';
import { SeparatedRows } from '@/components/separated-rows';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { CRESCENT_DUA } from '@/constants/crescent-dua';
import type { IconName } from '@/constants/icons';
import { DenseLabelScale, RowLeadingSlot, Spacing, UnitRow } from '@/constants/theme';
import { useHabits } from '@/hooks/use-habits';
import { useTheme } from '@/hooks/use-theme';
import type { CrescentSighting } from '@/lib/crescent';
import {
  afterSunset,
  besideSunset,
  clockTime,
  compassPoint,
  crescentWatch,
  eveningDate,
  handMeasure,
  openingEvening,
  tonightISO,
  verdictCopy,
} from '@/lib/crescent-watch';
import { todayLocalISO } from '@/lib/dates';
import { devicePlace } from '@/lib/geo';

/** What "Wed, Sep 30" takes in a segment at the ordinary text size, with air. */
const DATE_ROOM = 88;

/**
 * The new crescent: which evening to go out, where to look, and whether there is anything to find.
 *
 * The one screen that reads the sky and not the calendar, so it is careful about what each of them
 * may say. The verdict is astronomy for a clear evening. When the month begins is not on it.
 */
export default function CrescentScreen() {
  const { today } = useHabits();
  const { width, fontScale } = useWindowDimensions();
  // What it was when it opened: a screen held up against the sky shouldn't change its mind.
  // Until the day turns: left open since yesterday, it must not still say "Tonight" of that evening.
  const [{ day, watch, place, tonight, chosen }, setOpened] = useState(() => opened(today));
  if (day !== today) setOpened(opened(today));
  const evening = watch?.evenings[chosen];
  if (!watch || !evening) {
    return (
      <AppScreen centered>
        <EmptyState icon="moon" title="Calendar unavailable" body="This phone has no Islamic calendar to count the month from." />
      </AppScreen>
    );
  }

  const { sighting } = evening;
  const { title, body } = verdictCopy(evening);
  const found = sighting && sighting.verdict !== 'none';
  const segment = (width - 2 * Spacing.three) / watch.evenings.length;
  const nameOf = (iso: string) => (iso === tonight ? 'Tonight' : eveningDate(iso));
  return (
    <AppScreen>
      <ThemedText type="small" themeColor="textSecondary" style={styles.lead}>
        {[`${watch.monthName}’s crescent`, watch.evenings.length === 1 && nameOf(evening.iso), place.city].filter(Boolean).join(' · ')}
      </ThemedText>
      {watch.evenings.length > 1 ? (
        <Segmented
          options={watch.evenings.map((each, i) => ({
            value: String(i),
            label: each.iso === tonight ? 'Tonight' : eveningDate(each.iso, segment < DATE_ROOM * Math.min(fontScale, DenseLabelScale)),
            accessibilityLabel: `${nameOf(each.iso)}, ${verdictCopy(each).title}`,
          }))}
          value={String(chosen)}
          onChange={(value) => setOpened((was) => ({ ...was, chosen: Number(value) }))}
        />
      ) : null}
      {sighting ? <CrescentScene sighting={sighting} lat={place.lat} lon={place.lon} /> : null}

      <View style={styles.verdict} accessibilityLiveRegion="polite">
        <ThemedText type="heading" accessibilityRole="header">
          {title}
        </ThemedText>
        <ThemedText type="default" themeColor="textSecondary">
          {body}
        </ThemedText>
      </View>

      {found ? <Directions iso={evening.iso} sighting={sighting} /> : null}

      {found ? (
        <View style={styles.group}>
          <SectionLabel>When you see it</SectionLabel>
          <Surface padded contentStyle={styles.dua}>
            <ThemedText type="heading" style={styles.arabic} accessibilityLanguage="ar">
              {CRESCENT_DUA.arabic}
            </ThemedText>
            <ThemedText type="default">{CRESCENT_DUA.transliteration}</ThemedText>
            <ThemedText type="default" themeColor="textSecondary">
              {CRESCENT_DUA.meaning}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {CRESCENT_DUA.source}
            </ThemedText>
          </Surface>
        </View>
      ) : null}

      <View style={styles.notes}>
        <ThemedText type="small" themeColor="textSecondary">
          {placeNote(place)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          This is where the moon will be, not when the month begins. For that, follow your masjid. The moon is drawn larger than life.
        </ThemedText>
      </View>
    </AppScreen>
  );
}

/** What there is to show on `today`, as it stands this minute. */
function opened(today: string) {
  const now = new Date();
  const place = devicePlace();
  const watch = crescentWatch(today, now, place.lat, place.lon);
  return {
    day: today,
    place,
    watch,
    tonight: watch ? tonightISO(watch, today, now) : today,
    chosen: watch ? openingEvening(watch, today, now) : 0,
  };
}

function placeNote({ city, known }: ReturnType<typeof devicePlace>): string {
  if (!known) return 'Your phone’s time zone doesn’t name a place, so this is for Mecca. Where you are, it will differ.';
  return `Worked out for ${city ?? 'the main city of your time zone'}, from your phone’s time zone; the app never asks where you are. Elsewhere the time, the direction and the height differ, more the further you are.`;
}

/** When, which way and how high, in the order you need them outside. */
function Directions({ iso, sighting }: { iso: string; sighting: CrescentSighting }) {
  const { best, moonset, moonAz, moonAlt } = sighting;
  const point = compassPoint(moonAz);
  const bestISO = todayLocalISO(best);
  return (
    <Surface>
      <SeparatedRows>
        <Direction
          icon="clock"
          // Far north in summer the evening's best time is after midnight: say which night that is.
          title={bestISO === iso ? clockTime(best) : `${clockTime(best)}, ${eveningDate(bestISO)}`}
          detail={`The best time, ${afterSunset(sighting)}. The moon ${moonset ? `sets at ${clockTime(moonset)}` : 'stays above the horizon all night'}`}
        />
        <Direction icon="compass" title={point.charAt(0).toUpperCase() + point.slice(1)} detail={besideSunset(sighting)} />
        <Direction
          icon="hand"
          title={`${Math.max(1, Math.round(moonAlt))}° up`}
          detail={`About ${handMeasure(moonAlt)} above the horizon, at arm’s length`}
        />
      </SeparatedRows>
    </Surface>
  );
}

function Direction({ icon, title, detail }: { icon: IconName; title: string; detail: string }) {
  const theme = useTheme();
  return (
    <View style={[UnitRow, styles.row]} accessible accessibilityLabel={`${title.replace('°', ' degrees')}. ${detail}`}>
      <View style={RowLeadingSlot}>
        <AppIcon name={icon} color={theme.textSecondary} />
      </View>
      <View style={styles.rowText}>
        <ThemedText type="rowTitle">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {detail}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { paddingHorizontal: Spacing.one },
  verdict: { gap: Spacing.one, paddingHorizontal: Spacing.one },
  group: { gap: Spacing.two, paddingTop: Spacing.two },
  dua: { gap: Spacing.two },
  // Arabic reads from the right whatever the app's own direction, and its marks need the leading.
  // React Native swaps `right` for `left` in a right-to-left layout.
  arabic: { writingDirection: 'rtl', textAlign: I18nManager.isRTL ? 'left' : 'right', fontSize: 22, lineHeight: 40 },
  notes: { gap: Spacing.two, paddingHorizontal: Spacing.one },
  row: { gap: Spacing.three, paddingRight: Spacing.three },
  rowText: { flex: 1, gap: Spacing.half },
});
