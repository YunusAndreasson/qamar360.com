import { AnswerPage } from '@/components/answer-page';
import { DayBars } from '@/components/day-bars';
import { useBackIfStale } from '@/hooks/use-back-if-stale';
import { useHealth } from '@/hooks/use-health';
import { useTheme } from '@/hooks/use-theme';
import { formatCount } from '@/lib/health-format';

/** How the fitness answer was come to: four weeks of steps, or of exercise where that decided it. */
export default function FitnessScreen() {
  const theme = useTheme();
  const { answers, drawn, loading } = useHealth();
  useBackIfStale(!answers && !loading);
  if (!answers || !drawn) return null;
  const walking = answers.fitness.by === 'steps';
  return (
    <AnswerPage
      answer={answers.fitness}
      graph={
        drawn.fitness.values.some((value) => value) ? (
          (title) => <DayBars
            title={title}
            drawn={drawn.fitness}
            high={walking ? 9000 : 60}
            level={walking ? { at: 7000, label: '7,000' } : undefined}
            color={theme.accent}
            label={walking ? 'Steps each day' : 'Minutes of exercise each day'}
            what={answers.fitness.figure}
            note={answers.fitness.why ?? 'On average, over the last four weeks.'}
            from="Four weeks ago"
            to="Yesterday"
            read={(value) => (walking ? `${formatCount(value)} steps` : `${Math.round(value)} min`)}
          />
        ) : null
      }
      about="fitness"
      rule={[
        'The average of the last four weeks. Active is about 7,000 steps a day, or 150 minutes of exercise a week. Either is enough, and a hard minute, such as running, counts as two.',
        'Exercise is what your watch counted, or your workouts from other apps where that is more. If you use a wheelchair, steps are left out.',
        'Cardio fitness is an estimate from your watch, set beside people of your age and sex. It doesn’t change the answer, and nor does anything under Other fitness measurements.',
      ]}
    />
  );
}
