/**
 * The Health tab's three answers: how my heart is, my sleep, my fitness. Pure.
 *
 * Every number here has its source in `docs/health-sources.md`. The rules around them:
 *
 * - **A word that says what is so.** "Steady", "A little short", "Active": each question has its own
 *   words, because a grade ("Fair") says neither which way nor how far. No score.
 * - **Few things decide.** Only figures with a norm that holds for ordinary adults do. Heart rate
 *   variability, sleep stages, breathing and the rest are too noisy or have no such norm: they are
 *   shown beside the reader's own usual, and never move the word.
 * - **Not a medical claim.** Nothing names an illness, calls a figure abnormal or says a heart is
 *   good or healthy, and nothing is judged from one day.
 * - **What wasn't recorded isn't zero,** and is never spread over the days that were.
 * - **A Muslim's day is not a fault in it.** The parts of a night broken for prayer are added up, as
 *   is a rest at midday. Ramaḍān is named as the reason where it is one; the figure still stands.
 */
import { DATE_LOCALE, hijriParts, todayLocalISO } from '@/lib/dates';
import type { Alert, Person } from '@/lib/health';
import { formatCount, formatDegrees, formatDistance, formatHours, formatMinutes, formatSpeed, formatWeight, spokenHours } from '@/lib/health-format';
import { BEFORE, byWeek, civilDays, ENOUGH_NOW, median, onDays, signal, WEEK, type RecentDay, type Drawn, type RecentSamples, type Signal } from '@/lib/health-recent';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const TWO_WEEKS_MS = 14 * DAY_MS;
const RAMADAN = 9;
const ADULT = 18;
const OLDER = 65;

/** One figure on an answer's page. */
export type Measure = {
  label: string;
  value: string;
  unit?: string;
  /** The figure in words, where its symbols don't read aloud. */
  spoken?: string;
  /** What it is read against. */
  beside?: string;
  /** Already in the answer's own words, so not to be said again under them. */
  said?: boolean;
};

/** Measures that belong together, under a name. */
export type Group = { title: string; measures: Measure[] };

export type Answer = {
  /** The answer, or how far there is to go to one. `null` with nothing recorded. */
  word: string | null;
  /** Whether `word` is the answer yet. */
  settled: boolean;
  /** Both of the next two, or what there is to say without a figure. */
  reason: string;
  /** The figure the word rests on, in words of its own. */
  figure?: string;
  /** What that figure is to be held against. */
  why?: string;
  /** The figures that say most, the one that decided the word first. */
  basis: Measure[];
  /** What else was measured. */
  also: Group[];
  /** One thing that would move it, where there is one worth saying. */
  tip?: string;
  /** Apple's own alert stands in for the answer. */
  alert?: true;
};

export type Answers = {
  heart: Answer & { usual: Signal['usual'] };
  sleep: Answer;
  /** `by`: which of the two figures the word rests on. */
  fitness: Answer & { by: 'steps' | 'exercise' };
  /** At most one suggestion, whatever there is to say. */
  tip: string | null;
};

const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const known = (values: readonly (number | null)[]) => values.filter((value) => value !== null);
const inRamadan = (date: string) => hijriParts(date)?.month === RAMADAN;
const list = (measures: readonly (Measure | null)[]) => measures.filter((measure) => measure !== null);

/** The groups with something in them. */
const groups = (all: Record<string, readonly (Measure | null)[]>): Group[] =>
  Object.entries(all).flatMap(([title, measures]) => (measures.some((measure) => measure) ? [{ title, measures: list(measures) }] : []));

/** A figure and what it is held against, as one line. */
const told = (figure: string, why?: string) => ({ figure, why, reason: why ? `${figure}. ${why}` : `${figure}.` });

const dayOf = (ms: number) => new Date(ms).toLocaleDateString(DATE_LOCALE, { day: 'numeric', month: 'long' });

/** Something recorded, and not enough of it yet. */
const under = (have: number, need: number, things: string) => ({ word: `${have} of ${need} ${things}`, settled: false });
const NOTHING = { word: null, settled: false };

/** A figure beside the reader's own usual, or alone while there is none. */
function besideUsual(label: string, read: Signal | null, say: (value: number) => string, unit?: string): Measure | null {
  if (!read) return null;
  const { now, usual } = read;
  return { label, value: say(now), unit, beside: usual ? `Usually ${say(usual.low)} to ${say(usual.high)}` : undefined };
}

// ── Heart ───────────────────────────────────────────────────────────────

/** Beats either side of the reader's usual before it is called higher or lower: past what weeks do. */
const DRIFT = 5;
/** From here a resting heart rate is above what nearly all adults have, however steady. */
const HIGH_SIDE = 90;
const HIGH = 100;
/** Under this it is lower than nearly all adults have, though not than many who train hard. */
const LOW = 40;
function heart(days: readonly RecentDay[], samples: RecentSamples, now: number): Answers['heart'] {
  const week = days.slice(-WEEK);
  const before = days.slice(-WEEK - BEFORE, -WEEK);
  const lately = civilDays(now, WEEK);
  const earlier = civilDays(now, BEFORE, WEEK);
  const beats = (value: number) => String(Math.round(value));
  const over = (readings: RecentSamples['resting'], least: number) => signal(onDays(lately, readings), onDays(earlier, readings), least);
  const nightly = (key: 'sleepingHeart' | 'variability', least: number) =>
    signal(week.map((day) => day[key]), before.map((day) => day[key]), least);

  const resting = over(samples.resting, DRIFT);
  const recovery = known(onDays([...earlier, ...lately], samples.recovery));
  const own = besideUsual('Resting heart rate', resting, beats, 'bpm');
  // The reader's own readings and no word on them: what they mean is for a doctor to say.
  const lower = onDays([...earlier, ...lately], samples.diastolic);
  const pressure = onDays([...earlier, ...lately], samples.systolic).flatMap((upper, i) => (upper !== null && lower[i] != null ? [[upper, lower[i]] as const] : []));
  const [upperMean, lowerMean] = [0, 1].map((side) => beats(mean(pressure.map((pair) => pair[side]!))));
  const rest = {
    usual: resting?.usual ?? null,
    basis: list([
      own && { ...own, said: true },
      besideUsual('Lowest in sleep', nightly('sleepingHeart', 4), beats, 'bpm'),
      besideUsual('HRV in sleep', nightly('variability', 8), beats, 'ms'),
      pressure.length
        ? {
            label: 'Blood pressure',
            value: `${upperMean}/${lowerMean}`,
            unit: 'mmHg',
            spoken: `${upperMean} over ${lowerMean}`,
            beside: pressure.length === 1 ? 'Measured on one day' : `Average of ${pressure.length} days`,
          }
        : null,
    ]),
    also: groups({
      'On the move': [
        besideUsual('Walking', over(samples.walkingHeart, 5), beats, 'bpm'),
        recovery.length ? { label: 'Heart rate recovery', value: beats(median(recovery)), unit: 'bpm', beside: 'Drop in the minute after exercise' } : null,
      ],
    }),
  };

  if (!resting) {
    const have = known(onDays(lately, samples.resting)).length;
    return have
      ? { ...under(have, ENOUGH_NOW, 'days'), reason: 'Resting heart rate recorded this week.', ...rest }
      : { ...NOTHING, reason: 'Needs resting heart rate from a watch or ring.', ...rest };
  }
  // Compared as they are shown, so no word can disagree with the figures beside it.
  const bpm = Math.round(resting.now);
  const usual = resting.usual && { low: Math.round(resting.usual.low), high: Math.round(resting.usual.high) };
  const at = `${bpm} bpm at rest`;
  const beside = usual ? `Usually ${usual.low} to ${usual.high}.` : undefined;
  const say = (word: string, why?: string): Answers['heart'] => ({ word, settled: true, ...told(at, why), ...rest });
  if (bpm >= HIGH) return say('High', 'If that surprises you, see a doctor.');
  if (bpm < LOW) return say('Low', 'If that surprises you, see a doctor.');
  if (usual && bpm > usual.high) return say('Higher than usual', beside);
  if (usual && bpm < usual.low) return say('Lower than usual', beside);
  if (bpm >= HIGH_SIDE) return say('On the high side', 'Most adults are under 80.');
  if (!usual) return { word: 'Learning your usual', settled: false, ...told(at, 'Two weeks of readings give it something to compare.'), ...rest };
  return say('Steady', beside);
}

// ── Sleep ───────────────────────────────────────────────────────────────

const ENOUGH_SLEEP = 7;
const LONG_SLEEP = 9;
/** Judged to the quarter-hour: no watch is surer than that. */
const QUARTER = 0.25;
const ENOUGH_NIGHTS = 4;
/** Nights the bedtime is judged over, and how many of them there have to be. */
const BEDTIMES = 14;
const ENOUGH_BEDTIMES = 10;
/** Asleep this long, it was the day's main sleep whatever the hour: a night shift's is after sunrise. */
const MAIN_SLEEP_MS = 3 * HOUR_MS;
/** Minutes a bedtime may swing. */
const REGULAR = 90;

function spreadOf(values: readonly number[]): number {
  const middle = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - middle) ** 2, 0) / (values.length - 1));
}

function sleep(days: readonly RecentDay[], samples: RecentSamples, now: number): Answer {
  // A night still going on is not a short night.
  const closed = days.filter((day) => now >= day.sunrise);
  const nights = closed.slice(-WEEK).filter((day) => day.asleepAt !== null || day.asleep >= MAIN_SLEEP_MS);
  const before = closed.slice(-WEEK - BEFORE, -WEEK);
  const nightly = (key: 'breathing' | 'wristTemperature', least: number) =>
    signal(closed.slice(-WEEK).map((day) => day[key]), before.map((day) => day[key]), least);
  const average = (key: 'deep' | 'rem') => {
    const staged = nights.map((day) => day[key]).filter((ms) => ms > 0);
    return staged.length ? mean(staged) : null;
  };
  const deep = average('deep');
  const rem = average('rem');
  const hours = (label: string, ms: number | null): Measure | null =>
    ms === null ? null : { label, value: formatHours(ms), spoken: spokenHours(ms) };
  const clock = (key: 'asleepAt' | 'awakeAt') => {
    const times = known(nights.map((day) => day[key]));
    return times.length ? formatMinutes((Math.round(median(times) / 5) * 5 + 720) % 1440) : null;
  };
  const [from, until] = [clock('asleepAt'), clock('awakeAt')];
  const warmth = nightly('wristTemperature', 0.3);
  const breathed = samples.disturbances.filter(({ start }) => start > now - BEFORE * DAY_MS);
  const lit = known(onDays(civilDays(now, WEEK, 1), samples.daylight));
  const also = groups({
    'Your nights': [from && until ? { label: 'Usually asleep', value: `${from} to ${until}` } : null, hours('Deep sleep', deep), hours('REM sleep', rem)],
    'While you sleep': [
      besideUsual('Breathing rate', nightly('breathing', 1), (value) => value.toFixed(1), 'a minute'),
      warmth?.usual ? { label: 'Wrist temperature', value: formatDegrees(warmth.now - warmth.usual.middle), unit: 'from your usual' } : null,
      breathed.length >= ENOUGH_NIGHTS
        ? {
            label: 'Breathing disturbances',
            value: `${breathed.filter(({ elevated }) => elevated).length} of ${breathed.length}`,
            unit: 'nights',
            beside: 'Nights flagged by your watch',
          }
        : null,
    ],
    'Your days': [lit.length >= ENOUGH_NOW ? { label: 'Time in daylight', value: `${Math.round(mean(lit))} min`, unit: 'a day', beside: 'On days it was recorded' } : null],
  });

  if (nights.length < ENOUGH_NIGHTS) {
    return nights.length
      ? { ...under(nights.length, ENOUGH_NIGHTS, 'nights'), reason: 'Sleep recorded this week.', basis: [], also }
      : { ...NOTHING, reason: 'Needs sleep from a watch, a ring or a sleep app.', basis: [], also };
  }

  const asleep = mean(nights.map((day) => day.asleep));
  const slept = Math.round(asleep / HOUR_MS / QUARTER) * QUARTER;
  const naps = nights.some((day) => day.nap > 0);
  const amount = `${formatHours(asleep)} a day`;
  // Bedtimes move with the prayers and the meals of Ramaḍān, and take a while to move back.
  const bedtimes = closed.slice(-BEDTIMES);
  const onsets = bedtimes.some((day) => inRamadan(day.date)) ? [] : known(bedtimes.map((day) => day.asleepAt));
  // To the five minutes it is shown in.
  const swing = onsets.length >= ENOUGH_BEDTIMES ? Math.round(spreadOf(onsets) / 5) * 5 : null;
  const basis = list([
    {
      label: naps ? 'Asleep, naps included' : 'Asleep',
      value: formatHours(asleep),
      unit: 'a day',
      spoken: `${spokenHours(asleep)} a day`,
      beside: `Most adults need ${ENOUGH_SLEEP} to ${LONG_SLEEP} h`,
      said: true,
    },
    swing === null
      ? null
      : {
          label: 'Bedtime varies by',
          value: `${swing} min`,
          spoken: `${swing} minutes`,
          beside: swing > REGULAR ? `Under ${REGULAR} min is regular` : 'Regular, over the last two weeks',
        },
  ]);

  const say = (word: string, why?: string, tip?: string): Answer => ({ word, settled: true, ...told(amount, why), basis, also, tip });
  const short = (samples.person.age ?? 0) >= OLDER ? 5 : 6;
  if (slept < ENOUGH_SLEEP) {
    // Ramaḍān explains a short night; it doesn't make it a long one.
    const fasting = nights.filter((day) => inRamadan(day.date)).length * 2 >= nights.length;
    return say(
      slept < short ? 'Short' : 'A little short',
      fasting ? 'Nights are shorter in Ramaḍān.' : `Most adults need at least ${ENOUGH_SLEEP} h.`,
      fasting ? 'Rest at midday tomorrow. A nap counts toward the day’s sleep.' : 'Go to bed 30 minutes earlier tonight, or rest at midday tomorrow.',
    );
  }
  if (slept > LONG_SLEEP) return say('Long', `Most adults need ${ENOUGH_SLEEP} to ${LONG_SLEEP} h.`);
  if (swing !== null && swing > REGULAR) {
    return say('Enough, but irregular', 'Bedtimes change a lot from night to night.', 'Choose one bedtime and keep within an hour of it, days off too.');
  }
  return say('Enough', naps ? 'Naps included.' : undefined);
}

// ── Fitness ─────────────────────────────────────────────────────────────

/** Fitness doesn't come and go in a week. */
const FITNESS_DAYS = 28;
const ENOUGH_DAYS = 10;
const STEPS = { good: 7000, few: 4000 };
/** Minutes a week. A hard one, such as running, is worth two. */
const EXERCISE = { good: 150, little: 60 };
/** Days a week of strength training that are advised. */
const STRENGTH = 2;
/** Fewer days of logged food than this have no average worth giving. */
const LOGGED_DAYS = 3;

/** VO2 max at the 25th and 75th percentile, by sex and decade from the twenties. */
const VO2: Record<'male' | 'female', readonly (readonly [number, number])[]> = {
  male: [[40.1, 55.2], [35.9, 49.2], [31.9, 45], [27.1, 39.7], [23.7, 34.5], [20.4, 30.4]],
  female: [[30.5, 44.7], [25.3, 36.1], [22.1, 32.4], [19.9, 27.6], [17.2, 23.8], [15.6, 20.8]],
};

/** Where a cardio fitness stands among people of the same age and sex, when both are known. */
function cardio(value: number, { age, sex }: Person): string | undefined {
  if (!sex || age === undefined || age < 20 || age >= 80) return undefined;
  const decade = Math.floor(age / 10);
  const [quarter, threeQuarters] = VO2[sex][decade - 2]!;
  const who = `${sex === 'male' ? 'men' : 'women'} aged ${decade * 10} to ${decade * 10 + 9}`;
  const part = value < quarter ? 'Lower part of the range' : value > threeQuarters ? 'Upper part of the range' : 'Around the middle';
  return `${part} for ${who}`;
}

const STEADINESS = { ok: 'OK', low: 'Low', veryLow: 'Very low' };

/**
 * Minutes of exercise a week, and how many of them were hard. A day the watch was worn with none counts as none; a day it wasn't worn
 * counts as nothing at all. Where too little shows which was which, `least` is all that can be said:
 * what was recorded, with every other day taken as still.
 */
function exerciseOf(past: readonly string[], samples: RecentSamples): { minutes: number; hard: number; recorded: number; worn: number; least: boolean } | null {
  const trained = onDays(past, samples.exercise);
  const active = known(trained);
  if (!active.length) return null;
  const sum = active.reduce((total, value) => total + value, 0);
  const pushed = onDays(past, samples.hard).reduce<number>((total, value, i) => total + Math.min(value ?? 0, trained[i] ?? 0), 0);
  const lit = new Set(samples.heartRate.map(({ start }) => todayLocalISO(new Date(start))));
  const worn = past.filter((date, i) => trained[i] !== null || lit.has(date)).length;
  const sure = worn >= ENOUGH_DAYS && past.some((date) => lit.has(date));
  const weekly = (total: number) => Math.round((total / (sure ? worn : past.length)) * 7);
  return { minutes: weekly(sum), hard: weekly(pushed), recorded: sum, worn, least: !sure };
}

/** The four weeks a fitness answer rests on, by the figure that decided it, and by what it is held to. */
export function fitnessDays(samples: RecentSamples, by: 'steps' | 'exercise', now: number): { fitness: Drawn; trained: { drawn: Drawn; level: number } } {
  const dates = civilDays(now, FITNESS_DAYS, 1);
  const days = (values: (number | null)[]): Drawn => ({ dates, values, judged: FITNESS_DAYS });
  if (by === 'steps') {
    const steps = days(onDays(dates, samples.steps));
    return { fitness: steps, trained: { drawn: steps, level: STEPS.good } };
  }
  const minutes = onDays(dates, samples.exercise);
  const hard = onDays(dates, samples.hard);
  const worth = minutes.map((value, i) => (value === null ? null : value + Math.min(value, hard[i] ?? 0)));
  return { fitness: days(minutes), trained: { drawn: byWeek(days(worth)), level: EXERCISE.good } };
}

function fitness(samples: RecentSamples, now: number): Answers['fitness'] {
  // The running day is left out until it has closed, or every morning would open on a fall.
  const past = civilDays(now, FITNESS_DAYS, 1);
  const { wheelchair } = samples.person;
  // Steps say nothing about someone who doesn't walk.
  const walked = wheelchair ? [] : known(onDays(past, samples.steps));
  const steps = walked.length >= ENOUGH_DAYS ? Math.round(mean(walked) / 100) * 100 : null;
  const exercise = exerciseOf(past, samples);
  // The least there can have been is enough to call someone active, and never to say they weren't.
  const trainedEnough = exercise !== null && exercise.minutes + exercise.hard >= EXERCISE.good;
  const minutes = exercise && (!exercise.least || trainedEnough) ? exercise.minutes : null;
  const level = samples.vo2Max.length ? Math.round(median(samples.vo2Max.map(({ value }) => value)) * 10) / 10 : null;
  const speed = known(onDays(past, samples.walkingSpeed));
  const a = (label: string, readings: RecentSamples['steps'], say: (value: number) => string): Measure | null => {
    const told = known(onDays(past, readings));
    return told.length ? { label, value: say(mean(told)), unit: 'a day' } : null;
  };
  const eaten = known(onDays(past, samples.eaten));
  const strong = new Set(samples.workouts.filter(({ kind }) => kind === 'strength').map(({ start }) => todayLocalISO(new Date(start))));
  const strength = past.filter((date) => strong.has(date)).length;
  const [weighed, ...lighter] = [...samples.weight].reverse();
  const first = lighter.at(-1);
  const since = weighed && first && weighed.start - first.start >= TWO_WEEKS_MS ? first : null;
  const steady = samples.steadiness.at(-1);
  const climbed = known(onDays(past, samples.flights)).reduce((sum, value) => sum + value, 0);
  const by: 'steps' | 'exercise' = wheelchair || (minutes !== null && (steps === null || (steps < STEPS.good && trainedEnough))) ? 'exercise' : 'steps';
  const walks = steps === null ? null : `${formatCount(steps)} steps a day`;
  const hard = exercise?.hard ? `${exercise.hard} of it hard, which counts twice.` : null;
  const trains = minutes === null ? null : `${minutes} min of exercise a week`;
  const measures = {
    steps: steps === null ? null : { label: 'Steps', value: formatCount(steps), unit: 'a day', beside: `${formatCount(STEPS.good)} is a good level`, said: by === 'steps' },
    exercise:
      minutes === null
        ? null
        : { label: 'Exercise', value: `${minutes} min`, unit: 'a week', beside: `${EXERCISE.good} min is advised`, said: by === 'exercise' },
  };
  const rest = {
    by,
    basis: list([
      measures[by],
      measures[by === 'steps' ? 'exercise' : 'steps'],
      level === null ? null : { label: 'Cardio fitness, VO2 max', value: level.toFixed(1), beside: cardio(level, samples.person) },
    ]),
    also: groups({
      Training: [
        exercise && minutes === null ? { label: 'Exercise recorded', value: `${Math.round(exercise.recorded)} min`, unit: 'in four weeks' } : null,
        exercise?.hard ? { label: 'Hard exercise', value: `${exercise.hard} min`, unit: 'a week', beside: 'Such as running. Counts twice' } : null,
        strength
          ? { label: 'Strength training', value: `${Number((strength / 4).toFixed(1))} ${strength === 4 ? 'day' : 'days'}`, unit: 'a week', beside: `${STRENGTH} days are advised` }
          : null,
      ],
      Movement: [
        a('Distance', samples.distance, formatDistance),
        // A day without any is left out of the record, so they are spread over the days with steps.
        climbed && walked.length ? { label: 'Flights of stairs', value: String(Math.round(climbed / walked.length)), unit: 'a day' } : null,
        wheelchair ? a('Wheelchair pushes', samples.pushes, formatCount) : null,
        speed.length ? { label: 'Walking speed', value: formatSpeed(median(speed)) } : null,
        steady ? { label: 'Walking steadiness', value: STEADINESS[steady.level] } : null,
        a('Energy burned moving', samples.burned, (value) => `${formatCount(value)} kcal`),
      ],
      Body: [
        weighed
          ? {
              label: 'Weight',
              value: formatWeight(weighed.value),
              beside: since ? `${formatWeight(since.value)} on ${dayOf(since.start)}` : undefined,
            }
          : null,
        eaten.length >= LOGGED_DAYS ? { label: 'Energy eaten', value: `${formatCount(mean(eaten))} kcal`, unit: 'a day', beside: 'On days it was logged' } : null,
      ],
    }),
  };
  if (steps === null && minutes === null) {
    if (exercise && !walked.length) {
      return exercise.worn < ENOUGH_DAYS
        ? { ...under(exercise.worn, ENOUGH_DAYS, 'days'), reason: 'Exercise recorded so far.', ...rest }
        : { word: 'Not sure yet', settled: false, reason: 'Share heart rate too. It shows which days you wore your watch.', ...rest };
    }
    return walked.length
      ? { ...under(walked.length, ENOUGH_DAYS, 'days'), reason: 'Steps recorded so far.', ...rest }
      : { ...NOTHING, reason: wheelchair ? 'Needs exercise from a watch.' : 'Needs steps from your phone, or exercise from a watch.', ...rest };
  }

  const say = (word: string, figure: string, why?: string | null, tip?: string): Answers['fitness'] => ({ word, settled: true, ...told(figure, why ?? undefined), ...rest, tip });
  if (by === 'steps' && steps! >= STEPS.good) return say('Active', walks!);
  if (trainedEnough) return say('Active', trains!, hard);
  const tip = wheelchair ? 'Add 10 minutes of exercise after one of your prayers.' : 'Add a 10-minute walk after one of your prayers. It is about 1,000 steps.';
  if (walks === null) {
    const little = wheelchair && minutes! < EXERCISE.little;
    return say(little ? 'Not very active' : 'Somewhat active', trains!, `${EXERCISE.good} min is advised.`, tip);
  }
  // A phone left on a table counts nothing, so few steps on a phone alone say little about the walker.
  if (steps! < STEPS.few && minutes === null) return say('Few steps counted', walks, 'A phone misses the walks it stays home from.');
  const still = steps! < STEPS.few && minutes! < EXERCISE.little;
  const ramadan = past.filter(inRamadan).length * 2 >= past.length;
  return say(
    still ? 'Not very active' : 'Somewhat active',
    walks,
    ramadan ? 'Most people walk less in Ramaḍān.' : `${formatCount(STEPS.good)} steps is a good level.`,
    tip,
  );
}

// ── Together ────────────────────────────────────────────────────────────

/** How long an alert is passed on. */
const ALERT_DAYS = 30;

const TOLD: Record<Alert['about'], string> = {
  heart: 'your heart',
  'blood pressure': 'your blood pressure',
  breathing: 'your breathing in sleep',
  'cardio fitness': 'your cardio fitness',
  'walking steadiness': 'how steadily you walk',
};

/**
 * Apple's own warning comes before anything worked out here, on the question it is about. That there
 * is none is never said: an alert that wasn't shared looks the same as no alert.
 */
function warned<T extends Answer>(answer: T, samples: RecentSamples, now: number, about: readonly Alert['about'][]): T {
  const [last] = samples.alerts.filter((alert) => about.includes(alert.about) && alert.at > now - ALERT_DAYS * DAY_MS).sort((a, b) => b.at - a.at);
  if (!last) return answer;
  return {
    ...answer,
    alert: true,
    word: 'Health alert',
    settled: true,
    reason: `Apple sent you an alert about ${TOLD[last.about]} on ${dayOf(last.at)}. Read it in the Health app.`,
    tip: undefined,
  };
}

/** The figure itself, for a reader the norms aren't for. */
function plain<T extends Answer>(answer: T): T {
  const also = answer.also.map(({ title, measures }) => ({ title, measures: measures.map((measure) => ({ ...measure, beside: undefined })) }));
  if (!answer.settled || !answer.figure || answer.alert) return { ...answer, also, tip: undefined };
  return {
    ...answer,
    word: answer.figure,
    figure: undefined,
    why: undefined,
    reason: 'The guidance used here is for adults, so this is only your own figure.',
    basis: answer.basis.map((measure) => ({ ...measure, beside: undefined })),
    also,
    tip: undefined,
  };
}

/** `days` as {@link readRecent} gives them, the one holding `now` last. */
export function answer(days: readonly RecentDay[], samples: RecentSamples, now: number): Answers {
  const child = samples.person.age !== undefined && samples.person.age < ADULT;
  const say = <T extends Answer>(read: T, about: readonly Alert['about'][]) => {
    const told = warned(read, samples, now, about);
    return child ? plain(told) : told;
  };
  const slept = say(sleep(days, samples, now), ['breathing']);
  const moved = say(fitness(samples, now), ['cardio fitness', 'walking steadiness']);
  return { heart: say(heart(days, samples, now), ['heart', 'blood pressure']), sleep: slept, fitness: moved, tip: slept.tip ?? moved.tip ?? null };
}
