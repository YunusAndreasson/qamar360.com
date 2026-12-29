/**
 * Keeps the OS schedule of lunar updates in step with the user's actual month.
 *
 * A local notification freezes its text the moment it is armed, which here is a feature rather
 * than a limitation: completions only ever happen inside the app, and the month's denominator
 * is the whole month rather than month-to-date — so degrees computed when the app was last open
 * are still exactly right when the notification fires days later. What that does demand is a
 * re-arm whenever the figure has moved, which is what this hook is.
 *
 * Lives beside {@link useHabits} rather than inside it: that provider is long enough already,
 * and the only thing this needs from it is a user, a day, and a hint that something was ticked.
 */
import { useEffect, useEffectEvent, useRef } from 'react';
import { AppState } from 'react-native';

import { deviceLocation } from '@/lib/geo';
import { loadProgress } from '@/lib/load-progress';
import { planLunarFires } from '@/lib/lunar-schedule';
import { lunarUpdateCopy } from '@/lib/lunar-update';
import {
  notificationsAvailable,
  permissionGranted,
  scheduleLunarUpdates,
} from '@/lib/notifications';
import { usePreference } from '@/lib/preferences';
import type { MonthSummary } from '@/lib/progress';

type Args = {
  userId: string | null;
  /** The live local day — re-arms across a midnight rollover. */
  today: string;
  /** Ids already ticked for `today`, so a write still in flight doesn't undercount the month. */
  doneToday: string[];
  /** True during the first load; arming from an empty habit list would schedule a wrong figure. */
  loading: boolean;
  /**
   * Any cheap value that moves when the month's completion does. Deliberately not an effect
   * dependency — re-fetching progress on every tick would be absurd. It is read at the moment
   * the app goes to the background, to decide whether a re-arm is owed at all.
   */
  progressKey: string;
};

async function arm(userId: string, today: string, doneToday: string[], signal: AbortSignal): Promise<void> {
  if (signal.aborted) return;
  const { lat, lon } = deviceLocation();
  const fires = planLunarFires(today, lat, lon);
  if (fires.length === 0) {
    await scheduleLunarUpdates([]); // no Islamic calendar on this runtime — nothing to say
    return;
  }
  // Next month's greeting never quotes progress. Skip both reads when it's all that's left.
  let month: MonthSummary | null = null;
  if (fires.some((fire) => !fire.future)) {
    month = await loadProgress(userId, today, doneToday).then(
      (progress) => progress.month,
      () => null, // A failed read still sends the updates, only without a figure.
    );
  }
  // Cancellation must cover the read too: the scheduler's own epoch only starts when called.
  if (signal.aborted) return;

  await scheduleLunarUpdates(
    fires.map((fire) => {
      const { title, body, assetKey } = lunarUpdateCopy(fire, month);
      return { at: fire.at, title, body, assetKey, milestone: fire.hijriDay };
    }),
  );
}

export function useLunarUpdates({ userId, today, doneToday, loading, progressKey }: Args): void {
  const enabled = usePreference('lunarUpdates');
  // The Hijri adjustment moves which Gregorian evening every milestone falls on, so it has to
  // re-arm exactly as a day rollover does.
  const hijriOffset = usePreference('hijriOffset');

  /** The `progressKey` the armed schedule was built from — `null` while nothing is armed. */
  const armedKey = useRef<string | null>(null);
  const pendingArm = useRef<AbortController | null>(null);

  // Effect Event (non-reactive): reads the latest ids and key without making the
  // effects below depend on values that change on every tick — and without a ref written
  // during render, which is exactly what this hook exists to avoid.
  const rearm = useEffectEvent((onlyIfChanged: boolean) => {
    if (!notificationsAvailable || !enabled || loading || !userId) return;
    if (onlyIfChanged && armedKey.current === progressKey) return; // nothing moved since the last arm
    pendingArm.current?.abort();
    const controller = new AbortController();
    pendingArm.current = controller;
    armedKey.current = progressKey;
    void arm(userId, today, doneToday, controller.signal)
      .then(async () => {
        // Without the permission nothing was scheduled; a grant made later has to arm it.
        if (!controller.signal.aborted && !(await permissionGranted())) armedKey.current = null;
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        armedKey.current = null; // failed — let the next background attempt try again
      });
  });

  // Gated on `loading`: arming from habits that are not in yet would bake a zero into a month that
  // isn't empty. Nothing is cleared meanwhile, or later because a read failed: what is already armed
  // with the OS stays until its replacement is ready, or a start without network would lose it.
  // The `loading` flip re-runs this once the real habits are in.
  useEffect(() => {
    if (!notificationsAvailable) return;
    if (!enabled || !userId) void scheduleLunarUpdates([]);
    else if (!loading) rearm(false);
    // Invalidate reads on every lifecycle change, including sign-out/unmount.
    return () => {
      pendingArm.current?.abort();
      pendingArm.current = null;
      armedKey.current = null;
    };
  }, [loading, userId, enabled, today, hijriOffset]);

  // Signing out unmounts the provider this lives in. Clearing the OS schedule also supersedes a
  // rebuild that had already started.
  useEffect(() => {
    if (!notificationsAvailable || !userId) return;
    return () => void scheduleLunarUpdates([]);
  }, [userId]);

  // Backgrounding is the last honest moment to bake the figure — the user is done ticking, and
  // everything they did is already in the local state this reads.
  useEffect(() => {
    if (!notificationsAvailable || !userId || !enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') rearm(true);
    });
    return () => sub.remove();
  }, [userId, enabled]);
}
