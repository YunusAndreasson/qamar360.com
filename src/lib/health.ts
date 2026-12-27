/**
 * Apple Health, read only.
 *
 * The one door to the native module (`modules/qamar-health`). What comes through it is held in
 * memory while the app runs and nowhere else: it is never written to storage (the phone's backup
 * would carry it off), never sent to our servers, and never put in an analytics or crash event.
 *
 * A read the user refused looks exactly like one with nothing recorded, because Apple hides which it
 * was. So nothing here can report a refusal, and no screen may claim one.
 */
import { requireOptionalNativeModule } from 'expo';

import type { SleepSample } from '@/lib/sleep';

export type TotalMetric = 'steps' | 'distance' | 'burned' | 'eaten';
export type DailyMetric = 'restingHeartRate' | 'vo2Max';
/** One bucket of a reading: when it starts (epoch ms) and what it holds. */
export type Reading = { start: number; value: number };

type HealthModule = {
  isAvailable(): boolean;
  /** Whether the system sheet has something left to ask. */
  shouldRequest(): Promise<boolean>;
  request(): Promise<void>;
  sleep(from: number, to: number): Promise<SleepSample[]>;
  /** Sums in even buckets of `minutes`, counted from `from`; empty ones are left out. */
  totals(metric: TotalMetric, from: number, to: number, minutes: number): Promise<Reading[]>;
  /** A day's average, for each day that has one. */
  daily(metric: DailyMetric, from: number, to: number): Promise<Reading[]>;
};

const native = requireOptionalNativeModule<HealthModule>('QamarHealth');

/** `null` where there is no health store to read: Android for now, and builds before the module. */
export const health: HealthModule | null = native?.isAvailable() ? native : null;
