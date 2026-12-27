import { Stack, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/app-button';
import { AppScreen } from '@/components/app-screen';
import { ErrorBanner } from '@/components/error-banner';
import { HeaderIconButton } from '@/components/header-icon-button';
import { HealthRow } from '@/components/health-row';
import { MonthHorizon } from '@/components/month-horizon';
import { SeparatedRows } from '@/components/separated-rows';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Icons } from '@/constants/icons';
import { DenseLabelScale, Spacing } from '@/constants/theme';
import { useHealth } from '@/hooks/use-health';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useTheme } from '@/hooks/use-theme';
import { NATIVE_TOOLBAR } from '@/lib/header-options';
import { formatCount, formatHours, formatWait, heartThanLast, sleepThanLast, spokenHours, stepsThanLast } from '@/lib/health-format';
import type { RecordedDay } from '@/lib/health-record';

/**
 * Health: the month's nights and days, then what they come to.
 *
 * The picture is the screen. Under it is one line per measure, with its average and nothing to
 * decode; the graph behind each average is a tap away, and so is any single day.
 */
export default function HealthScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { access, connect, connecting, loading, error, dismissError, refresh, month, days, now, today, back, go, canGo, sleep, movement, heart } = useHealth();
  const { refreshControl } = usePullToRefresh(refresh);
  const openAbout = () => router.navigate('/health/about');

  const reading = (index: number) => dayReading(days[index]!);
  const openDay = (index: number) => router.navigate({ pathname: '/health/day', params: { date: days[index]!.date } });

  // What the line under the picture says before anything is touched: the last night there is.
  const resting = (() => {
    if (today < 0) return { when: `${days.length} ${month.name}`, what: reading(days.length - 1) };
    const day = days[today]!;
    // Until this day's sun is up, its night is still going on, and the last one is the day before's.
    const lastNight = now >= day.sunrise ? day : days[today - 1];
    if (lastNight && lastNight.asleep > 0) return { when: 'Last night', what: `${formatHours(lastNight.asleep)} asleep` };
    if (access === 'open' && day.walked > 0) return { when: 'Today', what: `${formatCount(day.walked)} steps` };
    return now < day.fajr
      ? { when: 'Tonight', what: `Fajr in ${formatWait(day.fajr - now)}` }
      : { when: 'Today', what: `Maghrib in ${formatWait(day.end - now)}` };
  })();

  const before = back === 0 ? 'last month' : 'the month before';
  const heartNow = heart?.months.at(-1 - back)?.reading;
  const heartLast = heart?.months.at(-2 - back)?.reading ?? null;
  const rows = [
    sleep.now ? (
      <HealthRow
        key="sleep"
        label="Sleep"
        sublabel={sleepThanLast(sleep.now.average, sleep.last?.average ?? null, before)}
        value={formatHours(sleep.now.average)}
        unit="a night"
        spoken={`${spokenHours(sleep.now.average)} a night`}
        onPress={() => router.navigate('/health/sleep')}
      />
    ) : null,
    movement.now ? (
      <HealthRow
        key="movement"
        label="Movement"
        sublabel={stepsThanLast(movement.now.average, movement.last?.average ?? null, before)}
        value={formatCount(movement.now.average)}
        unit="steps a day"
        onPress={() => router.navigate('/health/movement')}
      />
    ) : null,
    heartNow ? (
      <HealthRow
        key="heart"
        label="Heart"
        sublabel={heartThanLast(heartNow.average, heartLast?.average ?? null, before)}
        value={String(Math.round(heartNow.average))}
        unit="bpm at rest"
        onPress={() => router.navigate('/health/heart')}
      />
    ) : null,
  ];
  const measured = rows.some(Boolean);

  return (
    <>
      <Stack.Screen
        options={
          NATIVE_TOOLBAR
            ? {}
            : {
                headerRight: () => (
                  <HeaderIconButton icon={Icons.info} color={theme.accent} accessibilityLabel="About this picture" onPress={openAbout} />
                ),
              }
        }
      />
      {NATIVE_TOOLBAR ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon={Icons.info.sf} onPress={openAbout} tintColor={theme.accent} accessibilityLabel="About this picture" />
        </Stack.Toolbar>
      ) : null}
      <AppScreen transparent refreshControl={access === 'open' ? refreshControl : undefined} contentStyle={styles.content}>
        <ErrorBanner message={error} onDismiss={dismissError} />

        <View style={styles.month}>
          <ThemedText type="heading" accessibilityRole="header" style={styles.name}>
            {month.name}
          </ThemedText>
          <HeaderIconButton
            icon={Icons.chevronLeft}
            color={canGo(-1) ? theme.textSecondary : theme.textDisabled}
            accessibilityLabel="Month before"
            disabled={!canGo(-1)}
            onPress={() => go(-1)}
          />
          <HeaderIconButton
            icon={Icons.chevronRight}
            color={canGo(1) ? theme.textSecondary : theme.textDisabled}
            accessibilityLabel="Month after"
            disabled={!canGo(1)}
            onPress={() => go(1)}
          />
        </View>

        <View style={styles.bleed}>
          {/* A new month is a new picture: nothing under a finger in the last one carries over. */}
          <MonthHorizon key={month.start} describe={(index) => `${index + 1} ${month.name}, ${reading(index)}`} onOpen={openDay}>
            {(focused) => {
              const line = focused === null ? resting : { when: `${focused + 1} ${month.name}`, what: reading(focused) };
              return (
                <View style={styles.caption}>
                  <ThemedText type="small" themeColor="textSecondary" maxFontSizeMultiplier={DenseLabelScale}>
                    {line.when}
                  </ThemedText>
                  <ThemedText type="defaultSemiBold" maxFontSizeMultiplier={DenseLabelScale} numberOfLines={1} style={styles.what}>
                    {line.what}
                  </ThemedText>
                </View>
              );
            }}
          </MonthHorizon>
        </View>

        {access === 'ask' ? (
          <Surface padded contentStyle={styles.card}>
            <View style={styles.words}>
              <ThemedText type="heading">Connect Apple Health</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                See your sleep, steps and heart in these days. Read on this phone, never saved or uploaded.
              </ThemedText>
            </View>
            <AppButton onPress={() => void connect()} busy={connecting}>
              Connect
            </AppButton>
          </Surface>
        ) : measured ? (
          <Surface>
            <SeparatedRows>{rows}</SeparatedRows>
          </Surface>
        ) : access === 'open' && !loading && !error ? (
          // Never "you said no": a refusal and an empty record look the same from here.
          <Surface padded contentStyle={styles.words}>
            <ThemedText type="heading">{back === 0 ? 'Nothing to show yet' : 'Nothing recorded this month'}</ThemedText>
            {back === 0 ? (
              <ThemedText type="small" themeColor="textSecondary">
                Qamar360 sees what Apple Health holds and what you share from it. To change what it can see, open the Health
                app, tap your picture, then Apps.
              </ThemedText>
            ) : null}
          </Surface>
        ) : null}
      </AppScreen>
    </>
  );
}

/** A day in a few words: its night if there was one recorded, else how far it went. */
function dayReading(day: RecordedDay): string {
  if (day.asleep > 0) return `${formatHours(day.asleep)} asleep`;
  if (day.walked > 0) return `${formatCount(day.walked)} steps`;
  return day.fasted ? 'Fasted' : 'Nothing recorded';
}

const styles = StyleSheet.create({
  content: { gap: Spacing.two },
  month: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1 },
  bleed: { marginHorizontal: -Spacing.three },
  caption: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  what: { flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
  card: { gap: Spacing.three },
  words: { gap: Spacing.one },
});
