import { expect, it, jest } from '@jest/globals';

import type * as Dates from '@/lib/dates';
import { monthDays, monthStart, summarizeHeart } from '@/lib/health-record';


// A phone whose Intl has no Umm al-Qura calendar. Every tab mounts at launch, so a month that
// couldn't be built here would take the whole app down, not just this one.
jest.mock('@/lib/dates', () => ({
  ...jest.requireActual<typeof Dates>('@/lib/dates'),
  hijriParts: () => null,
  hijriMonthRange: () => null,
}));

it('falls back to the civil month, and says that it has', () => {
  const month = monthDays('2026-12-27', { lat: 59.33, lon: 18.07 }, 18);
  expect(month).toMatchObject({ start: '2026-12-01', name: 'December', hijri: false });
  expect(month.days).toHaveLength(31);
  expect(monthStart('2026-12-27', 10)).toBe('2026-02-01');
  const heart = summarizeHeart([{ start: Date.parse('2026-09-10T12:00:00Z'), value: 60 }], [], new Map(), '2026-12-27')!;
  expect(heart.months).toHaveLength(12);
  expect(heart.months.some((m) => m.ramadan)).toBe(false);
});
