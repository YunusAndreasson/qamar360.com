import { AnswerPage } from '@/components/answer-page';
import { HeartDays } from '@/components/heart-days';
import { HeartYear } from '@/components/heart-year';
import { useBackIfStale } from '@/hooks/use-back-if-stale';
import { useHealth } from '@/hooks/use-health';

/** Fewer months than this are no line: a reader may share only the last thirty days. */
const MONTHS_TO_DRAW = 3;

/** How the heart's answer was come to: the week at rest, over the reader's own usual. */
export default function HeartScreen() {
  const { answers, drawn, heart, loading } = useHealth();
  useBackIfStale(!answers && !loading);
  if (!answers || !drawn) return null;
  const year = heart && heart.months.filter(({ reading }) => reading).length >= MONTHS_TO_DRAW ? heart.months : null;
  return (
    <AnswerPage
      answer={answers.heart}
      graph={drawn.heart.values.some((value) => value !== null) ? (title) => <HeartDays title={title} drawn={drawn.heart} usual={answers.heart.usual} what={answers.heart.figure} note={answers.heart.why} /> : null}
      about="heart"
      more={year ? { title: 'Over the year', graph: <HeartYear months={year} /> } : null}
      extra={
        heart?.fasting && heart.otherwise
          ? [
              {
                title: 'Fasting',
                measures: [
                  { label: 'At rest on days you fasted', value: String(Math.round(heart.fasting)), unit: 'bpm', beside: `${Math.round(heart.otherwise)} on other days` },
                ],
              },
            ]
          : []
      }
      rule={[
        'The last seven days are set beside the four weeks before them. Steady means they are inside your usual range. A ring is a day outside it.',
        'A cold, a hard week, short sleep, pregnancy or a new medicine can all move it for a while. Getting fitter tends to lower it, and under 40 is common only in people who train hard.',
        'Heart rate in sleep and its variability, HRV, are beside your own usual. They swing too much from day to day to change the answer. Blood pressure is shown as you measured it, with no word on it.',
        'It can’t tell you that your heart is well. If something feels wrong, see a doctor.',
      ]}
    />
  );
}
