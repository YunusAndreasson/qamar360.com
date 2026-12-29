import { useEffect, useEffectEvent } from 'react';
import { AppState } from 'react-native';

/** The pause between two tries while something on screen could not be loaded. */
const RETRY_MS = 10_000;

/**
 * Bring a screen's data back without being asked: again and again while a read has `failed`, so it
 * loads by itself once the network works, and once on every return from the background, where it may
 * have changed elsewhere. `recover` must be quiet: it runs over content the user is looking at.
 */
export function useRecovery(failed: boolean, recover: () => Promise<unknown>): void {
  const run = useEffectEvent(recover);

  useEffect(() => {
    // Only a real return: iOS passes through `inactive` for every system dialog.
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      else if (state === 'active' && away) {
        away = false;
        void run();
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!failed) return;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const wait = () => {
      timer = setTimeout(() => {
        const work = AppState.currentState === 'background' ? Promise.resolve() : run();
        const next = () => {
          if (active) wait();
        };
        void work.then(next, next);
      }, RETRY_MS);
    };
    wait();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [failed]);
}
