import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { createRefreshGuard } from '@/lib/refresh-guard';

const TIMEOUT_MS = 12_000;
type Guard = ReturnType<typeof createRefreshGuard>;
type Result<T> = { data: T | null; error: unknown };

/** One read per provider and selected day. A failed refresh can leave valid rows
 * on screen. A failed day switch cannot make placeholders safe to edit or cache. */
export function useDayRead<T>(
  userId: string | null,
  day: string,
  seeded: boolean,
  guard: Guard,
  load: (userId: string, day: string, signal: AbortSignal) => PromiseLike<Result<T>>,
  commit: (rows: T) => void,
) {
  const [state, setState] = useState({ userId, day, ready: seeded, failed: false });
  if (state.day !== day || state.userId !== userId) {
    setState({ userId, day, ready: false, failed: false });
  }
  const flight = useRef<{ controller: AbortController; work: Promise<boolean> } | null>(null);

  // Focus effects depend on a stable refresh function. Switching dates should
  // only run the date query, not repeat the whole initial load.
  const selected = useRef({ userId, day });
  useLayoutEffect(() => {
    selected.current = { userId, day };
    return () => {
      const previous = flight.current;
      flight.current = null;
      previous?.controller.abort();
    };
  }, [userId, day]);
  const refresh = useCallback(() => {
    const { userId, day } = selected.current;
    if (!userId) return Promise.resolve(true);
    if (flight.current) return flight.current.work;
    const controller = new AbortController();
    const current = () => flight.current?.controller === controller;
    // Bound the entire read, including time queued behind a pending mutation.
    // Abort also releases callers if the transport ignores cancellation.
    const cancelled = new Promise<false>((resolve) => {
      controller.signal.addEventListener('abort', () => resolve(false), { once: true });
    });
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const read = Promise.resolve().then(() => guard.read(
      () => load(userId, day, controller.signal),
      ({ data, error }) => {
        if (error || data == null) return false;
        commit(data);
        return true;
      },
      () => current() && !controller.signal.aborted,
    ));
    const work = Promise.race([read, cancelled]).catch(() => false).then((ok) => {
      clearTimeout(timer);
      if (!current()) return true; // superseded or unmounted
      flight.current = null;
      setState((prev) => ({ userId, day, ready: !!ok || prev.ready, failed: !ok }));
      return !!ok;
    });
    flight.current = { controller, work };
    return work;
  }, [guard, load, commit]);

  return { ready: state.ready, failed: state.failed, refresh };
}
