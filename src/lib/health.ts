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

import type { Span } from '@/lib/health-month';
import type { SleepSample } from '@/lib/sleep';

/** Counts, metres, kilocalories and minutes, each by what it is. */
type TotalMetric = 'steps' | 'distance' | 'flights' | 'pushes' | 'burned' | 'eaten' | 'exercise' | 'daylight';
type AverageMetric =
  | 'restingHeartRate'
  | 'heartRate'
  /** Heart rate variability in ms, as SDNN and, from iOS 27, as RMSSD. Two measures of it, not to be
   *  set beside each other. */
  | 'variability'
  | 'variabilityRmssd'
  | 'walkingHeartRate'
  /** Beats the heart rate falls by in the first minute after a workout. */
  | 'recovery'
  | 'breathing'
  | 'wristTemperature'
  | 'vo2Max'
  /** Metres a second. */
  | 'walkingSpeed'
  /** mmHg. */
  | 'systolic'
  | 'diastolic'
  /** Kilograms. */
  | 'weight';
/** One bucket of a reading: when it starts (epoch ms) and what it holds. */
export type Reading = { start: number; value: number };
/** What some figures have to be read against. Each is missing when it isn't set or isn't shared. */
export type Person = { age?: number; sex?: 'female' | 'male'; wheelchair?: true };
/** What Apple's own features can warn a reader about. */
export const ALERTS = ['heart', 'blood pressure', 'breathing', 'cardio fitness', 'walking steadiness'] as const;
export type Alert = { at: number; about: (typeof ALERTS)[number] };
/** `gentle` is slower than a brisk walk, or is a walk and already in the steps. */
export type Workout = Span & { kind: 'strength' | 'gentle' | 'other' };

type HealthModule = {
  isAvailable(): boolean;
  /** Whether the system sheet has something left to ask. */
  shouldRequest(): Promise<boolean>;
  request(): Promise<void>;
  sleep(from: number, to: number): Promise<SleepSample[]>;
  /** Sums in even buckets of `minutes`, counted from `from`; empty ones are left out. */
  totals(metric: TotalMetric, from: number, to: number, minutes: number): Promise<Reading[]>;
  /** A day's average, for each day that has one. */
  daily(metric: AverageMetric, from: number, to: number): Promise<Reading[]>;
  /** Averages in even buckets of `minutes`, counted from `from`; empty ones are left out. */
  averages(metric: AverageMetric, from: number, to: number, minutes: number): Promise<Reading[]>;
  /** When Apple's own features warned the reader about one of {@link ALERTS}. */
  alerts(about: Alert['about'], from: number, to: number): Promise<Span[]>;
  /** From any app or device, oldest first. */
  workouts(from: number, to: number): Promise<Workout[]>;
  /** Stretches of hard effort, six METs or more. */
  vigorous(from: number, to: number): Promise<Span[]>;
  /** Nights' breathing disturbances, by Apple's own line. */
  disturbances(from: number, to: number): Promise<{ start: number; elevated: boolean }[]>;
  /** Walking steadiness, by Apple's own levels, oldest first. */
  steadiness(from: number, to: number): Promise<{ start: number; level: 'ok' | 'low' | 'veryLow' }[]>;
  person(): Person;
};

const native = requireOptionalNativeModule<HealthModule>('QamarHealth');

/** `null` where there is no health store to read: Android for now, and builds before the module. */
export const health: HealthModule | null = native?.isAvailable() ? native : null;
