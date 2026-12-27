import { LunarUpdatesSheet } from '@/components/lunar-updates-sheet';

/**
 * The lunar updates offered once, unasked, as the first closed day's celebration fades (see
 * `DayCompleteProvider`). Registered over the day so the offer lands on it.
 */
export default function LunarUpdatesOfferScreen() {
  return <LunarUpdatesSheet source="first_day_completed" />;
}
