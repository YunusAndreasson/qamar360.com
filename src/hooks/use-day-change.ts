import { useEffect, useEffectEvent, type RefObject } from 'react';
import { AppState } from 'react-native';

import { todayLocalISO } from '@/lib/dates';

// One civil clock for every mounted screen. Compute tomorrow in local time so the
// timer spans a 23- or 25-hour day when the clocks change.
const listeners = new Set<() => void>();

function startClock() {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(check, midnight.getTime() - now.getTime());
  };
  function check() {
    clearTimeout(timer);
    schedule();
    for (const notify of listeners) notify();
  }
  schedule();
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') check();
  });
  return () => {
    clearTimeout(timer);
    subscription.remove();
  };
}

let stopClock: (() => void) | undefined;

export function useDayChange(day: RefObject<string>, onChange: (today: string) => void) {
  const check = useEffectEvent(() => {
    const today = todayLocalISO();
    if (today !== day.current) onChange(today);
  });
  useEffect(() => {
    const notify = () => check();
    listeners.add(notify);
    stopClock ??= startClock();
    notify();
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        stopClock?.();
        stopClock = undefined;
      }
    };
  }, []);
}
