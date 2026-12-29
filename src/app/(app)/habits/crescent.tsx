import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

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
import { RowLeadingSlot, Spacing, UnitRow } from '@/constants/theme';
import { useHabits } from '@/hooks/use-habits';
import { useTheme } from '@/hooks/use-theme';
import type { CrescentSighting } from '@/lib/crescent';
import {
  besideSunset,
  clockTime,
  compassPoint,
  crescentWatch,
  eveningDate,
  handMeasure,
  openingEvening,
  verdictCopy,
} from '@/lib/crescent-watch';
import { devicePlace } from '@/lib/geo';

/**
 * The new crescent: which evening to go out, where to look, and whether there is anything to find.
 *
 * The one screen that reads the sky and not the calendar, so it is careful about what each of them
 * may say. The verdict is astronomy for a clear evening. When the month begins is not on it.
 */
export default function CrescentScreen() {
  const { today } = useHabits();
  // What it was when it opened: a screen held up against the sky shouldn't change its mind.
  const [{ watch, place, opening }] = useState(() => {
    const now = new Date();
    const here = devicePlace();
    const next = crescentWatch(today, now, here.lat, here.lon);
    return { watch: next, place: here, opening: next ? openingEvening(next, today, now) : 0 };
  });
  const [chosen, setChosen] = useState(opening);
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
  return (
    <AppScreen>
      <ThemedText type="small" themeColor="textSecondary" style={styles.lead}>
        {`The crescent of ${watch.monthName}`}
      </ThemedText>
      {watch.evenings.length > 1 ? (
        <Segmented
          options={watch.evenings.map((each, i) => ({
            value: String(i),
            label: each.iso === today ? 'Tonight' : eveningDate(each.iso),
            accessibilityLabel: `${each.iso === today ? 'Tonight' : eveningDate(each.iso)}, ${verdictCopy(each).title}`,
          }))}
          value={String(chosen)}
          onChange={(value) => setChosen(Number(value))}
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

      {found ? <Directions sighting={sighting} /> : null}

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

function placeNote({ city, known }: ReturnType<typeof devicePlace>): string {
  if (!known) return 'Your phone’s time zone doesn’t name a place, so this is for Mecca. Where you are, it will differ.';
  return `Worked out for ${city ?? 'the main city of your time zone'}, from your phone’s time zone. The app never asks where you are. Further away, count the minutes from your own sunset; the direction and height change little nearby.`;
}

/** When, which way and how high, in the order you need them outside. */
function Directions({ sighting }: { sighting: CrescentSighting }) {
  const { best, sunset, moonset, moonAz, moonAlt } = sighting;
  const wait = Math.max(1, Math.round((best.getTime() - sunset.getTime()) / 60_000));
  const point = compassPoint(moonAz);
  return (
    <Surface>
      <SeparatedRows>
        <Direction
          icon="clock"
          title={clockTime(best)}
          detail={`${wait} ${wait === 1 ? 'minute' : 'minutes'} after sunset${moonset ? `. The moon is down at ${clockTime(moonset)}` : ''}`}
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
  arabic: { writingDirection: 'rtl', textAlign: 'right', fontSize: 22, lineHeight: 40 },
  notes: { gap: Spacing.two, paddingHorizontal: Spacing.one },
  row: { gap: Spacing.three, paddingRight: Spacing.three },
  rowText: { flex: 1, gap: Spacing.half },
});
