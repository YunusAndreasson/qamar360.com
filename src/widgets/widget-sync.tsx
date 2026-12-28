import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { useDayRecord } from '@/hooks/use-day-record';
import { useHabits } from '@/hooks/use-habits';
import { useTasks } from '@/hooks/use-tasks';
import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import { deviceLocation } from '@/lib/geo';
import { usePreference } from '@/lib/preferences';
import { computeMonthSummary } from '@/lib/progress';
import { sunsetOn } from '@/lib/sun';

import { dailyReading, orbitReading } from './model';
import { publishProgress, refreshWidgets, scheduleWidgets } from './publisher';

function failed(error: unknown) {
  if (__DEV__) console.warn('Widget refresh failed', error);
}

export function useWidgetCalendar() {
  const { user, initialized } = useAuth();
  const id = user?.id ?? null;
  const offset = usePreference('hijriOffset');
  useEffect(() => {
    if (!initialized) return;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      const day = todayLocalISO(now);
      const { lat, lon } = deviceLocation();
      const sunset = sunsetOn(day, lat, lon);
      const next = sunset && sunset > now ? sunset : localDate(addDaysISO(day, 1));
      const delay = next.getTime() - now.getTime() + 100;
      // Android has snapshots only. Keep an open app in step with the hourly worker.
      timer = setTimeout(refresh, Platform.OS === 'android' ? Math.min(delay, 3600000) : delay);
      try {
        void refreshWidgets(id).catch(failed);
      } catch (error) {
        failed(error);
      }
    }
    refresh();
    void scheduleWidgets().catch(failed);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [initialized, id, offset]);
}

export function WidgetSync() {
  const { user } = useAuth();
  const { habits, remainingToday, skipped, today, isToday, loading, completionsLoading, structureUnavailable } = useHabits();
  const { tasks, openToday, loading: tasksLoading } = useTasks();
  const { byDay } = useDayRecord();
  const offset = usePreference('hijriOffset');
  useEffect(() => {
    if (!user || loading || structureUnavailable || completionsLoading) return;
    const timer = setTimeout(() => {
      const readings = [];
      if (isToday && !tasksLoading) {
        readings.push(dailyReading(today, habits, skipped, remainingToday, tasks.length, openToday));
      }
      if (byDay) {
        const month = computeMonthSummary(habits, [...byDay.values()].flat(), today);
        readings.push(orbitReading(today, month, habits.length > 0));
      }
      if (readings.length) void publishProgress(user.id, today, readings).catch(failed);
    }, 350);
    return () => clearTimeout(timer);
  }, [user, habits, remainingToday, skipped, today, isToday, loading, structureUnavailable, completionsLoading,
    tasks, openToday, tasksLoading, byDay, offset]);
  return null;
}
