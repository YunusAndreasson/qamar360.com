import { useRouter } from 'expo-router';

import { AnswerPage } from '@/components/answer-page';
import { DayBars } from '@/components/day-bars';
import { HealthRow } from '@/components/health-row';
import { Horizon } from '@/constants/horizon';
import { useBackIfStale } from '@/hooks/use-back-if-stale';
import { useHealth } from '@/hooks/use-health';
import { useEffectiveScheme } from '@/hooks/use-theme';
import { formatHours } from '@/lib/health-format';

const HOUR_MS = 3_600_000;

/** How the sleep's answer was come to: the week being judged lit, beside the month before it. */
export default function SleepScreen() {
  const router = useRouter();
  const scheme = useEffectiveScheme();
  const { answers, drawn, loading } = useHealth();
  useBackIfStale(!answers && !loading);
  if (!answers || !drawn) return null;
  return (
    <AnswerPage
      answer={answers.sleep}
      graph={
        drawn.sleep.values.some((value) => value !== null) ? (
          (title) => <DayBars
            title={title}
            drawn={drawn.sleep}
            high={9}
            level={{ at: 7, label: '7 h' }}
            color={Horizon[scheme].asleep[1]}
            label="Hours asleep each day"
            what={answers.sleep.figure}
            note={answers.sleep.why ?? 'On average, over the last 7 days.'}
            from="Previous 4 weeks"
            to="Last 7 days"
            read={(hours) => formatHours(hours * HOUR_MS)}
          />
        ) : null
      }
      link={<HealthRow label="Sleep around Fajr" sublabel="Your nights beside the prayer times" onPress={() => router.navigate('/health/month')} />}
      about="sleep"
      rule={[
        'The average of the last seven days with sleep recorded. Enough is 7 to 9 hours for most adults. Sleep before and after Fajr counts together, and so do recorded naps.',
        'Waking for Fajr or for prayer at night is not held against it. Bedtimes are looked at over two weeks, and not in Ramaḍān.',
        'Most watches miss a nap of under an hour. Deep and REM sleep are the watch’s guess, so they don’t change the answer. Nor does anything else under Other sleep measurements.',
      ]}
    />
  );
}
