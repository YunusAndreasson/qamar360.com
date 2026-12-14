import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import { deviceLocation } from '@/lib/geo';
import { readStoredJSON, writeStoredJSON } from '@/lib/web-storage';

import { artwork, pruneArtwork } from './artwork';
import { card, type Card } from './card';
import { publish } from './layout';
import { lunarReading, lunarTimeline, type Reading } from './model';

const android = Platform.OS === 'android';
const TASK = 'qamar.widget-refresh';
const STATE = 'widgets.owner.v1';
type Owner = { id: string | null; day: string; fraction?: number };
const owner = () => readStoredJSON<Owner>(STATE);
const ink = ({ text, textSecondary, accent, background }: typeof Colors.dark | typeof Colors.light) =>
  ({ text, secondary: textSecondary, accent, background });
const colors = { dark: ink(Colors.dark), light: ink(Colors.light) };

function placeholder(kind: 'today' | 'orbit', signedIn: boolean): Card {
  return { ...card(kind, kind === 'today' ? 'Today' : 'Orbit', signedIn ? 'Open app' : 'Sign in'), colors };
}

// An account change invalidates every pending render, including background work. The owner
// marker stays in private app storage. Only the display strings and PNGs cross the app group.
let revision = 0;
let lunarVersion = 0;
export function bindWidgets(id: string | null) {
  const day = todayLocalISO();
  const previous = owner();
  if (previous?.id === id && previous.day === day) return;
  revision++;
  lunarVersion++;
  writeStoredJSON(STATE, { id, day });
  for (const kind of ['today', 'orbit'] as const) {
    publish([{ date: new Date(), props: placeholder(kind, !!id) }]);
  }
  if (previous?.fraction !== undefined) {
    // Drop the personal ring immediately while the new lunar timeline renders.
    publish([{ date: new Date(), props: { ...lunarReading(new Date(), deviceLocation()).card, colors } }]);
  }
  pruneArtwork(previous?.id !== id);
}

async function render(reading: Reading): Promise<Card> {
  const image = await artwork(reading).catch(() => undefined);
  const props = { ...reading.card, colors };
  return image ? { ...props, image } : props;
}

export async function publishProgress(id: string, day: string, readings: Reading[]) {
  if (owner()?.id !== id || todayLocalISO() !== day) return;
  const version = ++revision;
  const now = new Date();
  const midnight = localDate(addDaysISO(day, 1));
  for (const reading of readings) {
    const props = await render(reading);
    if (version !== revision || owner()?.id !== id || todayLocalISO() !== day) return;
    if (props.kind === 'moon') continue;
    publish([{ date: now, props }, { date: midnight, props: placeholder(props.kind, true) }]);
    if (props.kind === 'orbit' && owner()?.fraction !== reading.fraction) {
      writeStoredJSON(STATE, { id, day, fraction: reading.fraction });
      await publishMoon();
    }
  }
}

export async function publishMoon() {
  const version = ++lunarVersion;
  const now = new Date();
  const current = owner();
  const place = deviceLocation();
  const timeline = android ? [{ date: now, reading: lunarReading(now, place) }] : lunarTimeline(now, place);
  const entries = [];
  for (const { date, reading } of timeline) {
    // The date advances at sunset. Habit progress expires at civil midnight.
    const fraction = current?.id && current.day === todayLocalISO(date) && reading.phase
      ? current.fraction : undefined;
    const props = await render({ ...reading, fraction });
    if (version !== lunarVersion) return;
    entries.push({ date, props });
  }
  if (!android) {
    entries.push({
      date: localDate(addDaysISO(todayLocalISO(now), 7)),
      props: { ...card('moon', 'Moon', 'Open app'), colors },
    });
  }
  const latest = owner();
  if (current?.id !== latest?.id || current?.day !== latest?.day || current?.fraction !== latest?.fraction) return;
  publish(entries);
}

if (android) {
  // Date changes need no network access or credentials. Never carry yesterday's counts forward.
  TaskManager.defineTask(TASK, async () => {
    try {
      bindWidgets(owner()?.id ?? null);
      await publishMoon();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function scheduleWidgets() {
  if (android && !(await TaskManager.isTaskRegisteredAsync(TASK))) {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 });
  }
}
