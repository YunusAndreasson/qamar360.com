import { Stack, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/app-screen';
import { ErrorBanner } from '@/components/error-banner';
import { HeaderIconButton } from '@/components/header-icon-button';
import { HealthRow } from '@/components/health-row';
import { HorizonKey } from '@/components/horizon-key';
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
import { formatHours, formatWait, sleepThanLast, spokenHours } from '@/lib/health-format';
import type { RecordedDay } from '@/lib/health-record';

/**
 * Sleep around Fajr: a Hijri month's nights as one picture, what its marks are, and what the nights
 * came to. Any day opens.
 *
 * Its figures are the month's own, beside the month before, and judge nothing: that is the front of
 * the tab's to do.
 */
export function MonthView() {
  const theme = useTheme();
  const router = useRouter();
  const { access, error, dismissError, refresh, month, days, now, today, back, go, canGo, sleep } = useHealth();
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
    return now < day.fajr
      ? { when: 'Tonight', what: `Fajr in ${formatWait(day.fajr - now)}` }
      : { when: 'Today', what: `Maghrib in ${formatWait(day.end - now)}` };
  })();

  const before = back === 0 ? 'last month' : 'the month before';
  const rows = [
    sleep.now ? (
      <HealthRow
        key="sleep"
        label="Asleep"
        sublabel={sleepThanLast(sleep.now.average, sleep.last?.average ?? null, before)}
        value={formatHours(sleep.now.average)}
        unit="a day"
        spoken={`${spokenHours(sleep.now.average)} a day`}
      />
    ) : null,
    sleep.now && sleep.now.tahajjud > 0 ? <HealthRow key="tahajjud" label="Nights up for Tahajjud" value={String(sleep.now.tahajjud)} /> : null,
    sleep.now && sleep.now.naps > 0 ? <HealthRow key="naps" label="Days with a qaylūlah" value={String(sleep.now.naps)} /> : null,
  ];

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

        <ThemedText themeColor="textSecondary">Each column is a day, from Maghrib to Maghrib. Time runs upwards.</ThemedText>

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

        <HorizonKey measured={access === 'open'} />

        {rows.some(Boolean) ? (
          <Surface>
            <SeparatedRows>{rows}</SeparatedRows>
          </Surface>
        ) : null}
      </AppScreen>
    </>
  );
}

/** A day in a few words. */
function dayReading(day: RecordedDay): string {
  if (day.asleep > 0) return `${formatHours(day.asleep)} asleep`;
  return day.fasted ? 'Fasted' : 'Nothing recorded';
}

const styles = StyleSheet.create({
  content: { gap: Spacing.three },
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
});
