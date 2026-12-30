import { useState } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppScreen } from '@/components/app-screen';
import { CrescentScene } from '@/components/crescent-scene';
import { EmptyState } from '@/components/empty-state';
import { SectionLabel } from '@/components/section-label';
import { Segmented } from '@/components/segmented';
import { SeparatedRows } from '@/components/separated-rows';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { CRESCENT_DUA } from '@/constants/crescent-dua';
import { DenseLabelScale, Spacing } from '@/constants/theme';
import { useHabits } from '@/hooks/use-habits';
import type { CrescentSighting } from '@/lib/crescent';
import {
  capital,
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
  const { title, note } = verdictCopy(evening);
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
        {note ? (
          <ThemedText type="default" themeColor="textSecondary">
            {note}
          </ThemedText>
        ) : null}
      </View>

      {found ? <Facts iso={evening.iso} sighting={sighting} /> : null}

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

/** The evening in the order it happens, then where to look. */
function Facts({ iso, sighting }: { iso: string; sighting: CrescentSighting }) {
  const { sunset, best, moonset, moonAz, moonAlt } = sighting;
  // Far north in summer the best time is after midnight: say which night that is.
  const at = (date: Date) => (todayLocalISO(date) === iso ? clockTime(date) : `${eveningDate(todayLocalISO(date))}, ${clockTime(date)}`);
  const degrees = Math.max(1, Math.round(moonAlt));
  return (
    <Surface>
      <SeparatedRows>
        <Fact label="Sunset" value={at(sunset)} />
        <Fact label="Best time to look" value={at(best)} />
        <Fact label="Moonset" value={moonset ? at(moonset) : 'Up all night'} />
        <Fact label="Direction" value={capital(compassPoint(moonAz))} />
        <Fact label="Height" value={`${degrees}°, ${handMeasure(moonAlt)} at arm’s length`} />
      </SeparatedRows>
    </Surface>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}, ${value.replace('°', ' degrees')}`}>
      <ThemedText type="default" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="rowTitle">{value}</ThemedText>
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
  // Under its label, not squeezed beside it, when the text is large.
  fact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
  },
});
