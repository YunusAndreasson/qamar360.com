import { useState } from 'react';

import { HealthDetail, Key } from '@/components/health-detail';
import { HealthRow } from '@/components/health-row';
import { barColumns, MonthBars } from '@/components/month-bars';
import { ScrubCaption } from '@/components/scrub-caption';
import { ThemedText } from '@/components/themed-text';
import { Horizon } from '@/constants/horizon';
import { useBackIfStale } from '@/hooks/use-back-if-stale';
import { useColumnScrub } from '@/hooks/use-column-scrub';
import { useHealth } from '@/hooks/use-health';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';
import { formatHours, formatMinutes, spokenHours } from '@/lib/health-format';

const HOUR_MS = 3_600_000;

/** A month's sleep, night by night. */
export default function SleepScreen() {
  const theme = useTheme();
  const scheme = useEffectiveScheme();
  const { month, days, today, sleep, loading } = useHealth();
  const [width, setWidth] = useState(0);
  const count = today < 0 ? days.length : today + 1;
  const scrub = useColumnScrub({ count, ...barColumns(width, days.length) });
  useBackIfStale(!sleep.now && !loading);
  if (!sleep.now) return null;

  const { average, asleepBy, upAt, tahajjud, naps } = sleep.now;
  const longest = Math.max(...days.map((day) => day.asleep));
  const read = (index: number) => (days[index]!.asleep > 0 ? formatHours(days[index]!.asleep) : 'No sleep recorded');
  return (
    <HealthDetail
      figure={formatHours(average)}
      unit="a night"
      spoken={`${spokenHours(average)} a night`}
      caption={
        scrub.focused !== null ? (
          <ScrubCaption when={`${scrub.focused + 1} ${month.name}`} what={read(scrub.focused)} />
        ) : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {month.name}
            </ThemedText>
            {naps > 0 ? <Key color={theme.accent}>Qaylūlah</Key> : null}
          </>
        )
      }
      rows={[
        asleepBy !== null ? <HealthRow key="by" label="Usually asleep by" value={formatMinutes(asleepBy)} /> : null,
        upAt !== null ? <HealthRow key="up" label="Usually up at" value={formatMinutes(upAt)} /> : null,
        tahajjud > 0 ? <HealthRow key="tahajjud" label="Nights up for Tahajjud" value={String(tahajjud)} /> : null,
        naps > 0 ? <HealthRow key="naps" label="Days with a qaylūlah" value={String(naps)} /> : null,
      ]}>
      <MonthBars
        bars={days.map((day) => ({ base: day.asleep - day.nap, top: day.nap }))}
        today={today}
        max={Math.max(10 * HOUR_MS, longest)}
        lines={[3, 6, 9].map((hours) => ({ at: hours * HOUR_MS, label: `${hours} h` }))}
        baseColor={Horizon[scheme].asleep[1]}
        topColor={theme.accent}
        scrub={scrub}
        onLayout={setWidth}
        label={`Sleep each night of ${month.name}`}
        describe={(index) => (index === null ? `${spokenHours(average)} on average` : `${index + 1} ${month.name}, ${read(index)}`)}
      />
    </HealthDetail>
  );
}
