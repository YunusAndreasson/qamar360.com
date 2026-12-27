import { useState } from 'react';

import { HealthDetail, Key } from '@/components/health-detail';
import { HealthRow } from '@/components/health-row';
import { barColumns, MonthBars } from '@/components/month-bars';
import { ScrubCaption } from '@/components/scrub-caption';
import { ThemedText } from '@/components/themed-text';
import { useBackIfStale } from '@/hooks/use-back-if-stale';
import { useColumnScrub } from '@/hooks/use-column-scrub';
import { useHealth } from '@/hooks/use-health';
import { useTheme } from '@/hooks/use-theme';
import { formatCount, formatDistance } from '@/lib/health-format';

/** Past this a line every five thousand crowds the plot. */
const FAR = 20_000;

/** A month's steps, day by day, with the part walked before midday set apart. */
export default function MovementScreen() {
  const theme = useTheme();
  const { month, days, today, movement, loading } = useHealth();
  const [width, setWidth] = useState(0);
  const count = today < 0 ? days.length : today + 1;
  const scrub = useColumnScrub({ count, ...barColumns(width, days.length) });
  useBackIfStale(!movement.now && !loading);
  if (!movement.now) return null;

  const { average, morning, distance, burned, eaten } = movement.now;
  const max = Math.max(12_000, ...days.map((day) => day.walked));
  const step = max > FAR ? 10_000 : 5000;
  const lines = Array.from({ length: Math.floor(max / step) }, (_, i) => (i + 1) * step);
  const read = (index: number) => (days[index]!.walked > 0 ? `${formatCount(days[index]!.walked)} steps` : 'Nothing recorded');
  return (
    <HealthDetail
      figure={formatCount(average)}
      unit="steps a day"
      caption={
        scrub.focused !== null ? (
          <ScrubCaption when={`${scrub.focused + 1} ${month.name}`} what={read(scrub.focused)} />
        ) : (
          <>
            <ThemedText type="small" themeColor="textSecondary">
              {month.name}
            </ThemedText>
            <Key color={theme.accent}>Before midday</Key>
          </>
        )
      }
      rows={[
        <HealthRow key="morning" label="Before midday" value={formatCount(morning)} unit="steps a day" />,
        distance ? <HealthRow key="distance" label="Distance" value={formatDistance(distance)} unit="a day" /> : null,
        burned ? <HealthRow key="burned" label="Energy burned moving" value={`${formatCount(burned)} kcal`} unit="a day" /> : null,
        eaten ? <HealthRow key="eaten" label="Energy eaten" value={`${formatCount(eaten)} kcal`} unit="on days logged" /> : null,
      ]}>
      <MonthBars
        bars={days.map((day) => ({ base: day.morning, top: day.walked - day.morning }))}
        today={today}
        max={max}
        lines={lines.map((at) => ({ at, label: `${at / 1000}k` }))}
        baseColor={theme.accent}
        topColor={theme.accentTrack}
        scrub={scrub}
        onLayout={setWidth}
        label={`Steps each day of ${month.name}`}
        describe={(index) => (index === null ? `${formatCount(average)} steps a day on average` : `${index + 1} ${month.name}, ${read(index)}`)}
      />
    </HealthDetail>
  );
}
