import { describe, expect, it } from '@jest/globals';

import { addDaysISO, hijriMonthRange, localDate } from '@/lib/dates';
import { ALERTS, type Alert, type Reading, type Workout } from '@/lib/health';
import { average, byWeek, civilDays, exerciseByDay, heartDays, median, minutesByDay, readRecent, recentDays, signal, sleepDays, type RecentSamples } from '@/lib/health-recent';
import { answer, fitnessDays, type Answer, type Answers } from '@/lib/health-verdict';
import { islamicToday } from '@/lib/islamic-day';
import type { SleepSample } from '@/lib/sleep';

const HOUR = 3_600_000;
const stockholm = { lat: 59.33, lon: 18.07 };
const TODAY = '2026-12-27';

const nothing: RecentSamples = {
  sleep: [], heartRate: [], variability: [], breathing: [], steps: [], distance: [], burned: [], exercise: [], eaten: [], resting: [],
  walkingHeart: [], recovery: [], walkingSpeed: [], wristTemperature: [], vo2Max: [], alerts: [], person: {},
  flights: [], pushes: [], hard: [], workouts: [], daylight: [], systolic: [], diastolic: [], weight: [], disturbances: [], steadiness: [],
};

type Fill = (dates: string[], days: ReturnType<typeof recentDays>) => Partial<RecentSamples>;
/** Samples laid on the last five weeks, read at noon on `today` or another hour of it. */
function read(fill: Fill, today = TODAY, hour = 12) {
  const now = localDate(today, hour).getTime();
  const sky = recentDays(islamicToday(now, stockholm, 18).date, stockholm, 18);
  const samples = { ...nothing, ...fill(sky.map((day) => day.date), sky) };
  return { days: readRecent(sky, samples), samples, now };
}
function ask(...of: Parameters<typeof read>): Answers {
  const { days, samples, now } = read(...of);
  return answer(days, samples, now);
}
const daily = (dates: readonly string[], value: (back: number) => number): Reading[] =>
  dates.map((date, i) => ({ start: localDate(date).getTime(), value: value(dates.length - 1 - i) }));
/** A night of `hours` ending at seven, for each day. */
const nights = (dates: readonly string[], hours: number | ((back: number) => number), late: (back: number) => number = () => 0): SleepSample[] =>
  dates.map((date, i) => {
    const back = dates.length - 1 - i;
    const start = localDate(addDaysISO(date, -1), 23).getTime() + late(back) * HOUR;
    return { start, end: start + (typeof hours === 'number' ? hours : hours(back)) * HOUR, stage: 'asleep', source: 'watch' };
  });

const others = ({ also }: Answer) => also.flatMap(({ measures }) => measures);
const alert = (about: Alert['about'], date: string): Alert => ({ at: localDate(date, 9).getTime(), about });
/** `minutes` of a workout on each day. */
const workouts = (dates: readonly string[], minutes: number, kind: Workout['kind']): Workout[] =>
  dates.map((date) => ({ start: localDate(date, 17).getTime(), end: localDate(date, 17).getTime() + minutes * 60_000, kind }));

/** Half-hours of heart rate on each day: how a watch that was worn is told from one that wasn't. */
const worn = (dates: readonly string[]): Reading[] => dates.map((date) => ({ start: localDate(date, 12).getTime(), value: 70 }));

describe('heart', () => {
  it('is steady inside the reader’s own usual', () => {
    expect(ask((dates) => ({ resting: daily(dates, () => 57) })).heart).toMatchObject({ word: 'Steady', settled: true, reason: '57 bpm at rest. Usually 52 to 62.' });
  });

  it('says which way it moved, either way', () => {
    const to = (now: number) => ask((dates) => ({ resting: daily(dates, (back) => (back < 7 ? now : 72)) })).heart;
    expect(to(80)).toMatchObject({ word: 'Higher than usual', reason: '80 bpm at rest. Usually 67 to 77.' });
    expect(to(55)).toMatchObject({ word: 'Lower than usual', reason: '55 bpm at rest. Usually 67 to 77.' });
  });

  it('is not moved by one bad day', () => {
    expect(ask((dates) => ({ resting: daily(dates, (back) => (back === 1 ? 90 : 57)) })).heart.word).toBe('Steady');
  });

  it('leaves a steady 82 alone, and doesn’t call a steady 95, 104 or 38 only steady', () => {
    const at = (beats: number) => ask((dates) => ({ resting: daily(dates, () => beats) })).heart.word;
    expect(at(82)).toBe('Steady');
    expect(at(95)).toBe('On the high side');
    expect(at(104)).toBe('High');
    expect(at(38)).toBe('Low');
    expect(at(44)).toBe('Steady');
  });

  it('never calls a figure higher than a range it is shown inside', () => {
    expect(ask((dates) => ({ resting: daily(dates, (back) => (back < 7 ? 62.4 : 57)) })).heart).toMatchObject({ word: 'Steady', reason: '62 bpm at rest. Usually 52 to 62.' });
  });

  it('puts Apple’s own alert first, with its day', () => {
    const { heart } = ask((dates) => ({ resting: daily(dates, () => 57), alerts: [alert('heart', '2026-12-15')] }));
    expect(heart).toMatchObject({ word: 'Health alert', alert: true });
    expect(heart.reason).toMatch(/your heart on .*15/);
    // An old one has been read by now.
    expect(ask((dates) => ({ resting: daily(dates, () => 57), alerts: [alert('heart', '2026-11-20')] })).heart.word).toBe('Steady');
  });

  it('says how far it has got, and doesn’t call anything steady before it has a usual', () => {
    expect(ask((dates) => ({ resting: daily(dates.slice(-2), () => 57) })).heart).toMatchObject({ word: '2 of 4 days', settled: false });
    expect(ask((dates) => ({ resting: daily(dates.slice(-10), () => 57) })).heart).toMatchObject({ word: 'Learning your usual', settled: false });
    expect(ask(() => ({})).heart).toMatchObject({ word: null, settled: false });
  });

  it('never lets heart rate variability decide', () => {
    const { heart } = ask((dates, days) => ({
      resting: daily(dates, () => 57),
      sleep: nights(dates, 7.5),
      variability: days.map((day, i) => ({ start: day.fajr - 3 * HOUR, value: i > 28 ? 15 : 60 })),
    }));
    expect(heart.word).toBe('Steady');
    expect(heart.basis.map(({ label }) => label)).toContain('HRV in sleep');
  });
});

describe('sleep', () => {
  it.each([[8, 'Enough'], [7, 'Enough'], [6.4, 'A little short'], [5.2, 'Short'], [9.8, 'Long']] as const)('at %s hours is %s', (hours, word) => {
    expect(ask((dates) => ({ sleep: nights(dates, hours) })).sleep.word).toBe(word);
  });

  it('is judged to the quarter-hour: six minutes short of seven hours is seven hours', () => {
    expect(ask((dates) => ({ sleep: nights(dates, 6.9) })).sleep.word).toBe('Enough');
  });

  it('adds up a night broken for prayer, and doesn’t hold the gap against it', () => {
    const { sleep } = ask((dates) => ({
      sleep: nights(dates, 5.5).flatMap((night) => [night, { ...night, start: night.end + HOUR, end: night.end + 2.75 * HOUR }]),
    }));
    expect(sleep).toMatchObject({ word: 'Enough', reason: '7 h 15 min a day.' });
  });

  it('counts a rest at midday', () => {
    const { sleep } = ask((dates, days) => ({
      sleep: [...nights(dates, 6), ...days.map((day) => ({ start: day.midday, end: day.midday + 1.25 * HOUR, stage: 'asleep' as const, source: 'watch' }))],
    }));
    expect(sleep).toMatchObject({ word: 'Enough', reason: '7 h 15 min a day. Naps included.' });
  });

  it('counts the sleep of someone who works nights', () => {
    const { sleep } = ask((dates) => ({
      sleep: dates.slice(0, -1).map((date) => ({ start: localDate(date, 9).getTime(), end: localDate(date, 15).getTime() + 1.5 * HOUR, stage: 'asleep' as const, source: 'watch' })),
    }));
    expect(sleep.word).toBe('Enough');
    expect(sleep.reason).toMatch(/^7 h (29|30|31) min a day\.$/);
  });

  it('keeps a sleep that crosses Maghrib whole, for however few days there are', () => {
    const { sleep } = ask((dates) => ({
      sleep: dates.slice(-6, -2).map((date) => ({ start: localDate(date, 9).getTime(), end: localDate(date, 16).getTime(), stage: 'asleep' as const, source: 'watch' })),
    }));
    expect(sleep).toMatchObject({ word: 'Enough', reason: '7 h a day.' });
  });

  it('counts a short night on the day it was slept', () => {
    const { sleep } = ask((dates) => ({ sleep: nights(dates, (back) => (back === 0 ? 2 : 7)) }));
    expect(sleep.reason).toMatch(/^6 h 17 min/);
  });

  it('doesn’t take a nap on its own for a night’s sleep', () => {
    const { sleep } = ask((_, days) => ({ sleep: days.map((day) => ({ start: day.midday, end: day.midday + HOUR, stage: 'asleep' as const, source: 'watch' })) }));
    expect(sleep.settled).toBe(false);
  });

  it('says so when bedtimes swing by hours', () => {
    expect(ask((dates) => ({ sleep: nights(dates, 7.5, (back) => (back % 2 ? 4 : 0)) })).sleep.word).toBe('Enough, but irregular');
  });

  it('asks less of someone past sixty-five', () => {
    expect(ask((dates) => ({ sleep: nights(dates, 5.5), person: { age: 70 } })).sleep.word).toBe('A little short');
  });

  it('waits for four nights, and says how many there are', () => {
    expect(ask((dates) => ({ sleep: nights(dates.slice(-3), 5) })).sleep).toMatchObject({ word: '3 of 4 nights', settled: false });
  });

  it('names Ramaḍān as the reason without hiding how short the nights are', () => {
    let iso = TODAY;
    while (hijriMonthRange(iso)!.monthName !== hijriMonthRange('2027-02-20')!.monthName) iso = addDaysISO(iso, 1);
    const { sleep } = ask((dates) => ({ sleep: nights(dates, 4, (back) => (back % 2 ? 4 : 0)) }), addDaysISO(iso, 14));
    expect(sleep).toMatchObject({ word: 'Short', reason: '4 h a day. Nights are shorter in Ramaḍān.' });
  });
});

describe('fitness', () => {
  it('is active on steps alone, from a phone', () => {
    expect(ask((dates) => ({ steps: daily(dates, () => 8000) })).fitness).toMatchObject({ word: 'Active', by: 'steps', reason: '8,000 steps a day.' });
  });

  it('is active on exercise alone, with few steps or none counted', () => {
    const cycling = (dates: string[]) => ({ heartRate: worn(dates), exercise: daily(dates, () => 0).filter((_, i) => i % 2).map(({ start }) => ({ start, value: 58 })) });
    const few = ask((dates) => ({ ...cycling(dates), steps: daily(dates, () => 3000) })).fitness;
    const none = ask((dates) => cycling(dates)).fitness;
    expect(few).toMatchObject({ word: 'Active', by: 'exercise' });
    expect(none).toMatchObject({ word: 'Active', by: 'exercise', reason: '203 min of exercise a week.' });
  });

  it('doesn’t spread a day of exercise over weeks the watch lay in a drawer', () => {
    const { fitness } = ask((dates) => ({ steps: daily(dates, () => 3000), exercise: daily(dates.slice(-3, -2), () => 40), heartRate: worn(dates.slice(-3, -2)) }));
    expect(fitness.basis.map(({ label }) => label)).toEqual(['Steps']);
    expect(fitness.word).toBe('Few steps counted');
  });

  it('says the same whatever heart rate was read before the four weeks it covers', () => {
    const rides = (dates: string[]) => ({ steps: daily(dates, () => 3000), exercise: daily(dates.slice(-21, -11), () => 30) });
    const without = ask(rides).fitness;
    const old = ask((dates) => ({ ...rides(dates), heartRate: worn(dates.slice(1, 2)) })).fitness;
    expect(old).toEqual(without);
    // Unread days might have been rest or a watch in a drawer, so what was recorded is all that is said.
    expect(others(without)[0]).toEqual({ label: 'Exercise recorded', value: '300 min', unit: 'in four weeks' });
  });

  it('is never brought down by a little more to go on', () => {
    const rides = (dates: string[]) => ({ steps: daily(dates, () => 3000), exercise: daily(dates.slice(-8, -2), () => 100) });
    expect(ask(rides).fitness.word).toBe('Active');
    expect(ask((dates) => ({ ...rides(dates), heartRate: worn(dates.slice(-3, -2)) })).fitness.word).toBe('Active');
  });

  it('is the same after sunset as before it', () => {
    const walked = (hour: number) => ask(() => ({ steps: daily(civilDays(localDate(TODAY, 12).getTime(), 35), (back) => (back ? 7000 : 1400)) }), TODAY, hour).fitness;
    expect(walked(18)).toEqual(walked(12));
    expect(walked(18).word).toBe('Active');
  });

  it('is judged on the figure it shows', () => {
    const { fitness } = ask((dates) => ({ steps: daily(dates, () => 3000), exercise: daily(dates, () => 149.6 / 7), heartRate: worn(dates) }));
    expect(fitness).toMatchObject({ word: 'Active', reason: '150 min of exercise a week.' });
  });

  it('says few steps were counted, not that few were taken, without a watch', () => {
    expect(ask((dates) => ({ steps: daily(dates, () => 2000) })).fitness.word).toBe('Few steps counted');
    const watched = ask((dates) => ({ steps: daily(dates, () => 2000), exercise: daily(dates, () => 3), heartRate: worn(dates) })).fitness;
    expect(watched.word).toBe('Not very active');
  });

  it('shows cardio fitness beside people alike, and never lets it decide', () => {
    const active = (person: RecentSamples['person']) => ask((dates) => ({ steps: daily(dates, () => 9000), vo2Max: daily(dates.slice(-1), () => 28), person })).fitness;
    expect(active({ age: 38, sex: 'male' }).word).toBe('Active');
    expect(active({ age: 38, sex: 'male' }).basis.at(-1)!.beside).toBe('Lower part of the range for men aged 30 to 39');
    expect(active({}).basis.at(-1)!.beside).toBeUndefined();
    const edge = ask((dates) => ({ steps: daily(dates, () => 9000), vo2Max: daily(dates.slice(-1), () => 35.89), person: { age: 38, sex: 'male' } })).fitness;
    expect(edge.basis.at(-1)).toMatchObject({ value: '35.9', beside: 'Around the middle for men aged 30 to 39' });
  });

  it('leaves out the running day', () => {
    expect(ask((dates) => ({ steps: daily(dates, (back) => (back ? 7100 : 40)) })).fitness.word).toBe('Active');
  });
});

describe('an alert from Apple', () => {
  const told = (about: Alert['about']) => ask((dates) => ({ resting: daily(dates, () => 57), sleep: nights(dates, 8), steps: daily(dates, () => 9000), alerts: [alert(about, '2026-12-15')] }));

  it.each([
    ['heart', ['Health alert', 'Enough', 'Active']],
    ['blood pressure', ['Health alert', 'Enough', 'Active']],
    ['breathing', ['Steady', 'Health alert', 'Active']],
    ['cardio fitness', ['Steady', 'Enough', 'Health alert']],
    ['walking steadiness', ['Steady', 'Enough', 'Health alert']],
  ] as const)('about %s stands on the question it is about, and no other', (about, words) => {
    const { heart, sleep, fitness } = told(about);
    expect([heart.word, sleep.word, fitness.word]).toEqual(words);
  });
});

describe('exercise from other places', () => {
  it('takes the larger of the watch’s minutes and a workout’s, never both', () => {
    const counted = daily(['2026-12-01', '2026-12-02'], () => 30);
    const read = exerciseByDay(counted, [...workouts(['2026-12-02', '2026-12-03'], 45, 'other'), ...workouts(['2026-12-01'], 90, 'gentle'), ...workouts(['2026-12-01'], 90, 'strength')]);
    expect(read.map(({ value }) => value)).toEqual([30, 45, 45]);
  });

  it('counts overlapping workouts once', () => {
    const [run] = workouts(['2026-12-02'], 45, 'other');
    expect(minutesByDay([run!, run!]).map(({ value }) => value)).toEqual([45]);
  });

  it('counts a hard minute twice, and no more hard ones than there was exercise', () => {
    const run = (hard: number) => ask((dates) => ({ steps: daily(dates, () => 5000), exercise: daily(dates, () => 12), hard: daily(dates, () => hard), heartRate: worn(dates) })).fitness;
    expect(run(0).word).toBe('Somewhat active');
    expect(run(10)).toMatchObject({ word: 'Active', reason: '84 min of exercise a week. 70 of it hard, which counts twice.' });
    expect(run(60).reason).toBe('84 min of exercise a week. 84 of it hard, which counts twice.');
  });

  it('shows strength training, and never lets it decide', () => {
    const { fitness } = ask((dates) => ({ steps: daily(dates, () => 5000), workouts: workouts(dates.filter((_, i) => i % 4 === 0), 60, 'strength') }));
    expect(fitness.word).toBe('Somewhat active');
    expect(others(fitness).find(({ label }) => label === 'Strength training')).toMatchObject({ unit: 'a week', beside: '2 days are advised' });
  });
});

describe('a reader who uses a wheelchair', () => {
  const rolling = (more: (dates: string[]) => Partial<RecentSamples>) => ask((dates) => ({ steps: daily(dates, () => 300), person: { wheelchair: true }, ...more(dates) })).fitness;

  it('is judged on exercise alone, and never told to walk', () => {
    const active = rolling((dates) => ({ exercise: daily(dates, () => 25), heartRate: worn(dates), pushes: daily(dates, () => 2400) }));
    expect(active).toMatchObject({ word: 'Active', by: 'exercise' });
    expect(active.basis.map(({ label }) => label)).not.toContain('Steps');
    expect(others(active)).toContainEqual({ label: 'Wheelchair pushes', value: '2,400', unit: 'a day' });
    const still = rolling((dates) => ({ exercise: daily(dates, () => 5), heartRate: worn(dates) }));
    expect(still.word).toBe('Not very active');
    expect(still.tip).not.toMatch(/walk|step/);
  });

  it('is not judged on steps when there is nothing else', () => {
    expect(rolling(() => ({}))).toMatchObject({ word: null, reason: 'Needs exercise from a watch.' });
  });

  it('is told what is missing, when only the days with exercise can be seen', () => {
    expect(rolling((dates) => ({ exercise: daily(dates.slice(-6, -1), () => 10) }))).toMatchObject({ word: '5 of 10 days', settled: false });
    expect(rolling((dates) => ({ exercise: daily(dates, () => 10) }))).toMatchObject({ word: 'Not sure yet', settled: false });
  });
});

describe('what is only shown', () => {
  it('gives blood pressure as it was measured, from days with both halves, with no word on it', () => {
    const at = (upper: number) => ask((dates) => ({ resting: daily(dates, () => 57), systolic: daily(dates.slice(-3), () => upper), diastolic: daily(dates.slice(-2), () => 80) })).heart;
    expect(at(120).basis.at(-1)).toEqual({ label: 'Blood pressure', value: '120/80', unit: 'mmHg', spoken: '120 over 80', beside: 'Average of 2 days' });
    expect(at(185).word).toBe('Steady');
  });

  it('gives nights of breathing disturbances as Apple called them', () => {
    const { sleep } = ask((dates) => ({ sleep: nights(dates, 8), disturbances: dates.map((date, i) => ({ start: localDate(date).getTime(), elevated: i > 32 })) }));
    expect(sleep.word).toBe('Enough');
    expect(others(sleep).find(({ label }) => label === 'Breathing disturbances')).toMatchObject({ value: '3 of 28', unit: 'nights' });
  });

  it('sets a weight beside one from at least two weeks before', () => {
    const weight = (dates: (all: string[]) => string[]) => others(ask((all) => ({ steps: daily(all, () => 9000), weight: daily(dates(all), (back) => 78 + back) })).fitness).at(-1)!;
    expect(weight((all) => all.slice(-20))).toMatchObject({ label: 'Weight', beside: expect.stringMatching(/ on /) });
    expect(weight((all) => all.slice(-3)).beside).toBeUndefined();
  });

  it('spreads flights over every day there were steps', () => {
    const { fitness } = ask((dates) => ({ steps: daily(dates, () => 9000), flights: daily(dates.filter((_, i) => i % 2 === 0), () => 10) }));
    expect(others(fitness)).toContainEqual({ label: 'Flights of stairs', value: '5', unit: 'a day' });
  });
});

describe('the one thing to try', () => {
  it('is about sleep before steps, and is not there when nothing falls short', () => {
    expect(ask((dates) => ({ sleep: nights(dates, 5), steps: daily(dates, () => 4500) })).tip).toMatch(/bed/);
    expect(ask((dates) => ({ sleep: nights(dates, 8), steps: daily(dates, () => 4500) })).tip).toMatch(/walk/);
    expect(ask((dates) => ({ sleep: nights(dates, 8), steps: daily(dates, () => 9000) })).tip).toBeNull();
  });
});

describe('a reader under eighteen', () => {
  const young = (more: Partial<RecentSamples> = {}) =>
    ask((dates) => ({ resting: daily(dates, () => 90), sleep: nights(dates, 5), steps: daily(dates, () => 2000), person: { age: 15 }, ...more }));

  it('gets their own figures, with no norm beside them and nothing to try', () => {
    const { heart, sleep, fitness, tip } = young();
    expect([heart.word, sleep.word, fitness.word]).toEqual(['90 bpm at rest', '5 h a day', '2,000 steps a day']);
    expect([heart, sleep, fitness].flatMap(({ basis }) => basis).every((measure) => !measure.beside)).toBe(true);
    expect(tip).toBeNull();
  });

  it('is still told of an alert from their watch', () => {
    expect(young({ alerts: [alert('heart', addDaysISO(TODAY, -3))] }).heart.word).toBe('Health alert');
  });
});

it('never names an illness, calls a figure abnormal or gives a heart a clean bill of health', () => {
  const said = JSON.stringify([
    ...[39, 57, 86, 104].map((beats) => ask((dates) => ({ resting: daily(dates, () => beats), sleep: nights(dates, 5) }))),
    ...ALERTS.map((about) => ask((dates) => ({ systolic: daily(dates, () => 185), diastolic: daily(dates, () => 110), alerts: [alert(about, TODAY)] }))),
  ]);
  expect(said).not.toMatch(/abnormal|disease|apnea|insomnia|hypertension|tachy|brady|fibrillation|healthy|heart is (good|well|fine)/i);
});

it('marks only the figure the answer has already given', () => {
  // A variability of 52 beside a usual that starts at 52: the same digits, not the same thing.
  const { heart } = ask((dates, days) => ({ resting: daily(dates, () => 57), sleep: nights(dates, 8), variability: days.map((day) => ({ start: day.fajr - 3 * HOUR, value: 52 })) }));
  expect(heart.basis.map(({ label, said }) => [label, Boolean(said)])).toEqual([['Resting heart rate', true], ['HRV in sleep', false]]);
});

describe('signal', () => {
  it('widens the usual to how much this person’s own days swing, and never below what the measurement can tell', () => {
    const steady = signal(new Array(7).fill(50), new Array(28).fill(50), 5)!;
    expect(steady.usual).toEqual({ middle: 50, low: 45, high: 55 });
    const restless = signal(new Array(7).fill(50), Array.from({ length: 28 }, (_, i) => (i % 2 ? 40 : 60)), 5)!;
    expect(restless.usual!.high - restless.usual!.middle).toBeGreaterThan(10);
  });
});

describe('what is drawn beside an answer', () => {
  const told = (values: readonly (number | null)[]) => values.filter((value) => value !== null);

  it('is the heart’s seven days after the four weeks they are held against', () => {
    const { days, samples, now } = read((dates) => ({ resting: daily(dates, (back) => (back < 7 ? 75 : 66)) }));
    const { dates, values, judged } = heartDays(samples, now);
    expect([dates.length, dates.at(-1), judged]).toEqual([35, TODAY, 7]);
    expect(answer(days, samples, now).heart.figure).toBe(`${median(told(values.slice(-judged)))} bpm at rest`);
    expect(median(told(values.slice(0, -judged)))).toBe(66);
  });

  it('averages to the sleep the answer names, and keeps the place of a night with nothing recorded', () => {
    const { days, samples, now } = read((dates) => ({ sleep: nights(dates, (back) => (back < 7 ? 6 : 7.5)).filter((_, i) => i !== dates.length - 3) }));
    const { dates, values, judged } = sleepDays(days, now);
    expect(dates).toHaveLength(35);
    expect(values.at(-3)).toBeNull();
    expect(average(values.slice(-judged))).toBeCloseTo(6);
    expect(answer(days, samples, now).sleep.figure).toBe('6 h a day');
    expect(average(values.slice(0, -judged))).toBeCloseTo(7.5);
  });

  it('is the four weeks of steps, without today, where steps decided it', () => {
    const { days, samples, now } = read((dates) => ({ steps: daily(dates, (back) => (back === 0 ? 100 : 5200)) }));
    const { fitness } = answer(days, samples, now);
    const { fitness: drawn, trained } = fitnessDays(samples, fitness.by, now);
    expect([drawn.dates.length, drawn.dates.at(-1), average(drawn.values)]).toEqual([28, '2026-12-26', 5200]);
    expect(fitness.figure).toBe('5,200 steps a day');
    expect(trained).toEqual({ drawn, level: 7000 });
  });

  it('is a week’s exercise with its hard minutes twice, where exercise decided it', () => {
    const { samples, now } = read((dates) => ({ exercise: daily(dates, () => 10), hard: daily(dates, () => 4) }));
    const { fitness: drawn, trained } = fitnessDays(samples, 'exercise', now);
    expect(average(drawn.values)).toBe(10);
    expect(trained).toMatchObject({ level: 150, drawn: { values: [98, 98, 98, 98], judged: 4 } });
  });

  it('leaves a week empty only when none of its days say anything', () => {
    const dates = civilDays(localDate(TODAY, 12).getTime(), 14, 1);
    const values = dates.map((_, i) => (i < 7 ? null : i === 9 ? 20 : null));
    expect(byWeek({ dates, values, judged: 14 })).toEqual({ dates: [dates[0], dates[7]], values: [null, 20], judged: 2 });
  });
});
