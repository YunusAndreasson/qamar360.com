import { DenseLabelScale, Spacing, TouchTarget } from '@/constants/theme';

// Round down below a physical pixel so a Yoga float rounding up cannot wrap the final cell.
function cellWidth(available: number, columns: number, gap: number) {
  return Math.floor(((available - gap * (columns - 1)) / columns) * 1000) / 1000;
}

/** Preserve a common column width even on a short final row of anchor choices. */
export function momentCellWidth(available: number, fontScale: number) {
  const minCell = 80 * Math.min(DenseLabelScale, Math.max(1, fontScale));
  const columns = Math.max(1, Math.min(4, Math.floor((available + Spacing.two) / (minCell + Spacing.two))));
  return cellWidth(available, columns, Spacing.two);
}

/** Five or six columns divide all 30 days evenly on phones. */
export function monthDayWidth(available: number) {
  const capacity = Math.floor((available + Spacing.one) / (TouchTarget + Spacing.one));
  const columns = capacity >= 10 ? 10 : Math.max(1, Math.min(6, capacity));
  return cellWidth(available, columns, Spacing.one);
}
