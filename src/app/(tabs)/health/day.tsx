import { Canvas } from '@shopify/react-native-skia';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { FormSheet } from '@/components/form-sheet';
import { DayHorizonDrawing, groundImage } from '@/components/month-horizon-drawing';
import { ThemedText } from '@/components/themed-text';
import { Horizon } from '@/constants/horizon';
import { Spacing } from '@/constants/theme';
import { useBackIfStale } from '@/hooks/use-back-if-stale';
import { useHealth } from '@/hooks/use-health';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';
import { DATE_LOCALE, localDate } from '@/lib/dates';
import { formatClock, formatCount, formatHours, formatNear, spokenHours } from '@/lib/health-format';
import { horizonLayout, spread, yAt } from '@/lib/health-month';
import type { RecordedDay } from '@/lib/health-record';

const LINE = 20;
/** The least two words beside the bar may stand apart. */
const MARK_GAP = 18;
/** Where the clock times end, the sleep bar stands, and the steps begin. */
const TIMES = 148;
const BAR = { x: 172, width: 22 };
const STEPS = 262;
const HOUR = { least: 16, most: 21 };
const REST_OF_SHEET = 330;
const HOURS_DRAWN = 25;
const TAHAJJUD_ENDS_MS = 15 * 60_000;

/** One Islamic day, close enough to read: its times, its sleep, its steps and what was kept in it. */
export default function DaySheet() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { month, days, loading } = useHealth();
  const index = days.findIndex((day) => day.date === date);
  useBackIfStale(index < 0 && !loading);
  const day = days[index];
  if (!day) return null;
  return (
    <FormSheet
      title={`${index + 1} ${month.name}`}
      subtitle={localDate(day.date).toLocaleDateString(DATE_LOCALE, { weekday: 'long', month: 'long', day: 'numeric' })}>
      <Figures day={day} />
      <Day day={day} />
    </FormSheet>
  );
}

function Figures({ day }: { day: RecordedDay }) {
  const { access } = useHealth();
  return (
    <View style={styles.figures}>
      {day.asleep > 0 ? <Figure value={formatHours(day.asleep)} label="Asleep" spoken={`${spokenHours(day.asleep)} asleep`} /> : null}
      {day.walked > 0 ? <Figure value={formatCount(day.walked)} label="Steps" /> : null}
      {day.fasted ? <Figure value="Fasted" label="Dawn to Maghrib" kept /> : null}
      {access === 'open' && day.asleep === 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.none}>
          {day.walked > 0 ? 'No sleep recorded' : 'No sleep or steps recorded'}
        </ThemedText>
      ) : null}
    </View>
  );
}

function Figure({ value, label, spoken, kept = false }: { value: string; label: string; spoken?: string; kept?: boolean }) {
  return (
    <View accessible accessibilityLabel={spoken ?? `${value}, ${label}`}>
      <ThemedText type="heading" themeColor={kept ? 'complete' : 'text'} style={styles.figure}>
        {value}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

function Day({ day }: { day: RecordedDay }) {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  const window = useWindowDimensions();
  const { place } = useHealth();
  const [width, setWidth] = useState(0);
  const colors = Horizon[scheme];

  const hour = Math.min(HOUR.most, Math.max(HOUR.least, (window.height - REST_OF_SHEET) / HOURS_DRAWN));
  const layout = horizonLayout([day], width, hour, { left: 0, right: 0 });
  const ground = width > 0 ? groundImage([day], layout, place, scheme) : null;
  const at = (ms: number) => yAt(layout, day, ms);

  // The sky's own times, down the left. Told by the sun and rounded, so they never read as a timetable.
  const times = [
    { name: 'Maghrib', ms: day.end, y: at(day.end) + 11, night: false },
    { name: 'Sunrise', ms: day.sunrise, y: at(day.sunrise) - 6, night: false },
    { name: 'Fajr', ms: day.fajr, y: at(day.fajr), night: true },
    { name: 'Last third', ms: day.lastThird, y: at(day.lastThird), night: true },
    { name: 'Maghrib', ms: day.start, y: at(day.start) - 13, night: true },
  ];

  // Beside the bar: when sleep began and ended, and what a wake in it was for.
  const gold = scheme === 'dark' ? theme.complete : theme.moonlight;
  const marks: { y: number; text: string; color: string }[] = [];
  for (const wake of day.kept) {
    const spansFajr = wake.start < day.fajr && wake.end > day.fajr;
    if (day.fasted && spansFajr) {
      marks.push({ y: at(day.fajr) + 13, text: 'Suḥūr', color: gold }, { y: at(day.fajr) - 11, text: 'Fajr', color: gold });
    } else {
      const text = wake.start < day.fajr - TAHAJJUD_ENDS_MS ? 'Tahajjud' : 'Fajr';
      marks.push({ y: (at(wake.start) + at(wake.end)) / 2, text, color: gold });
    }
  }
  const night = day.sleep.filter((span) => span.start < day.sunrise);
  const slept = night[0];
  const woke = night.at(-1);
  if (slept && woke) {
    marks.push({ y: at(slept.start) - 3, text: formatClock(slept.start), color: colors.onNight });
    // Over the night the ink is white; once the sky has lightened, it is the page's own.
    const lightSky = woke.end > day.sunrise - 20 * 60_000;
    marks.push({ y: at(woke.end) + 4, text: formatClock(woke.end), color: lightSky ? theme.text : colors.onNight });
  }

  // A wake for Tahajjud can run close to the one for suḥūr, and a word needs its own line.
  const markYs = spread(marks.map((mark) => mark.y), MARK_GAP);

  return (
    <View style={[styles.day, { height: layout.height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <>
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <DayHorizonDrawing
              day={day}
              layout={layout}
              ground={ground}
              colors={theme}
              scheme={scheme}
              bar={BAR}
              axis={{ x: STEPS, reach: Math.max(40, width - STEPS - Spacing.three) }}
            />
          </Canvas>
          {times.map(({ name, ms, y, night: dark }) => (
            <View key={`${name}${ms}`} accessible accessibilityLabel={`${name}, about ${formatNear(ms)}`} style={[styles.time, { top: y - LINE / 2 }]}>
              <ThemedText type="small" maxFontSizeMultiplier={1} style={{ color: dark ? colors.onNightQuiet : theme.textSecondary }}>
                {name}
              </ThemedText>
              <ThemedText type="small" maxFontSizeMultiplier={1} style={[styles.number, { color: dark ? colors.onNight : theme.text }]}>
                {formatNear(ms)}
              </ThemedText>
            </View>
          ))}
          {marks.map((mark, index) => (
            <ThemedText
              key={`${mark.text}${mark.y}`}
              type="smallBold"
              maxFontSizeMultiplier={1}
              numberOfLines={1}
              style={[styles.mark, { top: markYs[index]! - LINE / 2, color: mark.color }]}>
              {mark.text}
            </ThemedText>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four, rowGap: Spacing.two, paddingHorizontal: Spacing.one },
  figure: { fontSize: 22, lineHeight: 28, fontVariant: ['tabular-nums'] },
  none: { alignSelf: 'center' },
  // Out to the sheet's own edges: it is a stretch of sky, not a card on one.
  day: { marginHorizontal: -Spacing.three },
  time: {
    position: 'absolute',
    left: Spacing.three + Spacing.one,
    width: TIMES - Spacing.three - Spacing.one,
    height: LINE,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  number: { fontVariant: ['tabular-nums'] },
  mark: { position: 'absolute', left: BAR.x + BAR.width / 2 + Spacing.two, height: LINE, fontVariant: ['tabular-nums'] },
});
