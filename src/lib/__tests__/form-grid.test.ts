import { describe, expect, it } from '@jest/globals';

import { Spacing, TouchTarget } from '@/constants/theme';
import { momentCellWidth, monthDayWidth } from '@/lib/form-grid';

describe('editor grids', () => {
  it.each([320, 360, 375, 390, 412, 430, 768])('fits a %ipt window without partial rows of dates', (width) => {
    const available = width - 2 * Spacing.four;
    const day = monthDayWidth(available);
    const columns = Math.round((available + Spacing.one) / (day + Spacing.one));
    expect(30 % columns).toBe(0);
    expect(day).toBeGreaterThanOrEqual(TouchTarget);
    expect(columns * day + (columns - 1) * Spacing.one).toBeCloseTo(available, 1);
    for (const scale of [1, 1.15, 1.3, 2]) {
      const cell = momentCellWidth(available, scale);
      const count = Math.round((available + Spacing.two) / (cell + Spacing.two));
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(4);
      expect(count * cell + (count - 1) * Spacing.two).toBeCloseTo(available, 1);
      expect(cell).toBeGreaterThanOrEqual(80 * Math.min(scale, 1.3));
    }
  });
});
