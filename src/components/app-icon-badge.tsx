import { useEffect, useEffectEvent } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { useHabitsSummary } from '@/hooks/use-habits';
import { useTasksSummary } from '@/hooks/use-tasks';
import { setAppBadgeCount } from '@/lib/notifications';

/**
 * Keeps the home-screen app-icon badge on what the day still asks of you, counted in **units**: one
 * per unsealed stack, one per open exchange, one per open task. Nothing else writes it, and it draws
 * nothing itself. Both providers' narrow summaries, so it re-renders only with the count.
 */
export function AppIconBadge() {
  const { remainingToday } = useHabitsSummary();
  const { openToday } = useTasksSummary();
  const { user } = useAuth();
  const count = user ? remainingToday + openToday : 0;

  // Zeroed on unmount so sign-out cannot leave the previous user's count on the icon.
  useEffect(() => {
    void setAppBadgeCount(count);
  }, [count]);
  useEffect(
    () => () => {
      void setAppBadgeCount(0);
    },
    [],
  );

  // Re-assert on every foreground. The Effect Event keeps the listener registered once while
  // reading the latest count at the event seam.
  const reassertBadge = useEffectEvent(() => {
    void setAppBadgeCount(count);
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') reassertBadge();
    });
    return () => sub.remove();
  }, []);

  return null;
}
