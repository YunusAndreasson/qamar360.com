import { expect, it } from '@jest/globals';

import { formatDistance, formatHours, formatWait, heartThanLast, sleepThanLast, stepsThanLast } from '@/lib/health-format';

const MIN = 60_000;

it('writes hours the way the picture does', () => {
  expect(formatHours(447 * MIN)).toBe('7 h 27');
  expect(formatHours(479.7 * MIN)).toBe('8 h 00');
});

it('says more or less, never better or worse', () => {
  expect(sleepThanLast(450 * MIN, 435 * MIN)).toBe('15 min more than last month');
  expect(sleepThanLast(390 * MIN, 460 * MIN)).toBe('1 h 10 less than last month');
  expect(sleepThanLast(450 * MIN, 449 * MIN)).toBe('About the same as last month');
  expect(sleepThanLast(450 * MIN, null)).toBeUndefined();
  expect(stepsThanLast(10_524, 9_900)).toBe('600 more than last month');
  expect(stepsThanLast(9_900, 10_524)).toBe('600 fewer than last month');
  expect(heartThanLast(57.6, 60.6)).toBe('3 lower than last month');
  expect(heartThanLast(57.6, 58.4)).toBe('Same as last month');
  // Looking back at an earlier month, "last month" would be the wrong one.
  expect(sleepThanLast(450 * MIN, 435 * MIN, 'the month before')).toBe('15 min more than the month before');
  expect(stepsThanLast(9_900, 9_901, 'the month before')).toBe('About the same as the month before');
});

it('follows the phone’s region for distance', () => {
  expect(formatDistance(7600, 'sv-SE')).toBe('7.6 km');
  expect(formatDistance(7600, 'en-US')).toBe('4.7 mi');
});

it('gives a wait, not a countdown', () => {
  expect(formatWait(7.2 * 60 * MIN)).toBe('about 7 h');
  expect(formatWait(41 * MIN)).toBe('about 40 min');
});
