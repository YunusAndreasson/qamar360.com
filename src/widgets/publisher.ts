import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import { deviceLocation } from '@/lib/geo';
import { readStoredJSON, writeStoredJSON } from '@/lib/web-storage';

import { artwork, pruneArtwork, skyArtwork } from './artwork';
import { card, type Card } from './card';
import { publish } from './layout';
import { lunarReading, lunarTimeline, type Reading } from './model';
import { skies, skyAt, skySchedule, type Sky } from './sky';

const android = Platform.OS === 'android';
const TASK = 'qamar.widget-refresh';
const STATE = 'widgets.owner.v1';
type Owner = { id: string | null; day: string; fraction?: number; today?: Card; orbit?: Card };
const owner = () => readStoredJSON<Owner>(STATE);
const { text, textSecondary, accent, background } = Colors.dark;
const ink = { text, secondary: textSecondary, accent, background };
// Older installed layouts select by system scheme.
const colors = { dark: ink, light: ink };
type Entry = { date: Date; props: Card };

// Merge independent data and lighting changes. A sky change only reuses the
// current card, never recalculates progress or extends it past midnight.
async function withSky(entries: Entry[]): Promise<Entry[]> {
  const now = entries[0]!.date;
  const place = deviceLocation();
  const changes = android ? [{ date: now, sky: skyAt(now, place) }] : skySchedule(now, place);
  const backgrounds = new Map<Sky, Card['sky']>();
  for (const { sky } of changes) {
    if (backgrounds.has(sky)) continue;
    const images = await skyArtwork(sky).catch(() => undefined);
    backgrounds.set(sky, { background: skies[sky].colors[0], ...images });
  }
  const times = new Set([...entries, ...changes].map(entry => entry.date.getTime()));
  let data = 0;
  let light = 0;
  return [...times].sort((a, b) => a - b).map(time => {
    while (entries[data + 1] && entries[data + 1]!.date.getTime() <= time) data++;
    while (changes[light + 1] && changes[light + 1]!.date.getTime() <= time) light++;
    const sky = backgrounds.get(changes[light]!.sky);
    return { date: new Date(time), props: { ...entries[data]!.props, sky } };
  });
}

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

function progressTimeline(now: Date, props: Card, signedIn: boolean) {
  const entries = [{ date: now, props }];
  if (!android && props.kind !== 'moon' && signedIn) {
    const midnight = localDate(addDaysISO(todayLocalISO(now), 1));
    entries.push({ date: midnight, props: placeholder(props.kind, true) });
  }
  return withSky(entries);
}

// Refresh without fetching habits or requiring credentials. Only same-day
// display cards are kept in private storage, alongside their owner marker.
export async function refreshWidgets(id: string | null) {
  bindWidgets(id);
  const version = revision;
  const now = new Date();
  const current = owner();
  if (current?.id !== id || current.day !== todayLocalISO(now)) return;
  for (const kind of ['today', 'orbit'] as const) {
    const props = current[kind] ?? placeholder(kind, !!id);
    const entries = await progressTimeline(now, props, !!id);
    const latest = owner();
    if (version !== revision || latest?.id !== id || latest.day !== todayLocalISO()) break;
    publish(entries);
  }
  if (owner()?.id === id) await publishMoon();
}

export async function publishProgress(id: string, day: string, readings: Reading[]) {
  if (owner()?.id !== id || todayLocalISO() !== day) return;
  const version = ++revision;
  const now = new Date();
  for (const reading of readings) {
    const props = await render(reading);
    if (version !== revision) return;
    if (props.kind === 'moon') continue;
    const entries = await progressTimeline(now, props, true);
    const current = owner();
    if (version !== revision || current?.id !== id || current.day !== day || todayLocalISO() !== day) return;
    const changed = props.kind === 'orbit' && current.fraction !== reading.fraction;
    writeStoredJSON(STATE, { ...current, [props.kind]: props, fraction: changed ? reading.fraction : current.fraction });
    publish(entries);
    if (changed) await publishMoon();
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
  const lit = await withSky(entries);
  if (version !== lunarVersion) return;
  const latest = owner();
  if (current?.id !== latest?.id || current?.day !== latest?.day || current?.fraction !== latest?.fraction) return;
  publish(lit);
}

if (android) {
  // Date changes need no network access or credentials. Never carry yesterday's counts forward.
  TaskManager.defineTask(TASK, async () => {
    try {
      await refreshWidgets(owner()?.id ?? null);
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
