import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, type RefObject } from 'react';

import { useDayChange } from '@/hooks/use-day-change';

/**
 * The refresh lifecycle every "read-only history" hook shares (`useProgress`, `useHabitStats`):
 * preload once on mount, clearing `loading` when it lands; refetch silently on focus, so ticks
 * made elsewhere show up on return; and refetch on a day rollover while the screen sits
 * backgrounded, since focus won't fire for that. `fetchData` is expected to dedupe its own
 * concurrent calls (a mount preload and an immediate focus can race).
 */
export function useRefreshLifecycle(
  userId: string | null,
  fetchData: () => Promise<void>,
  todayRef: RefObject<string>,
  setLoading: (loading: boolean) => void,
) {
  // Read once on mount, which owns the one loading gate.
  useEffect(() => {
    let active = true;
    void (async () => {
      await fetchData();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [fetchData, setLoading]);

  // Refetch on focus so ticks made elsewhere appear on return. Silent — the mount preload owns
  // the one-time loading gate, so this never re-shows the skeleton.
  useFocusEffect(
    useCallback(() => {
      void fetchData();
    }, [fetchData]),
  );

  useDayChange(todayRef, () => {
    if (userId) void fetchData();
  });
}
