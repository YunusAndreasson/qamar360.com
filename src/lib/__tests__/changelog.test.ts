import { describe, expect, it } from '@jest/globals';

import { changelogFor } from '@/lib/changelog';

const entries = [
  { ios: '3.0.0', android: '3.0.1', date: '2027-01-02', notes: { 'en-US': ['Three'] } },
  { ios: null, android: '2.0.0', date: '2026-12-20', notes: { 'en-US': ['Two'] } },
  { ios: '1.0.0', android: null, date: '2026-11', notes: { 'en-US': ['One'] } },
];

describe('changelogFor', () => {
  it('shows the platform version, newest first, and skips releases the platform never got', () => {
    expect(changelogFor(entries, 'ios')).toEqual([
      { version: '3.0.0', month: 'January 2027', notes: ['Three'] },
      { version: '1.0.0', month: 'November 2026', notes: ['One'] },
    ]);
    expect(changelogFor(entries, 'android').map((e) => e.version)).toEqual(['3.0.1', '2.0.0']);
  });
});
