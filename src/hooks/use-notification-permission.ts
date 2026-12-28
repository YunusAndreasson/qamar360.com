import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { permissionAskable, permissionGranted } from '@/lib/notifications';

/** `askable`: not allowed yet, and the OS will still show its dialog. `blocked`: only the phone's
 *  own settings can change it. `null` until the first read lands, or with no notifications here. */
export type NotificationPermission = 'granted' | 'askable' | 'blocked' | null;

async function readPermission(): Promise<NotificationPermission> {
  const [granted, askable] = await Promise.all([permissionGranted(), permissionAskable()]);
  if (granted === null) return null;
  return granted ? 'granted' : askable ? 'askable' : 'blocked';
}

/**
 * The OS's answer on notifications, read without prompting and kept current while a screen shows it:
 * again on every return to the foreground (it is changed in the phone's settings), and on regaining
 * focus (the lunar-updates sheet asks over Settings, which never leaves the foreground).
 */
export function useNotificationPermission(): NotificationPermission {
  const [permission, setPermission] = useState<NotificationPermission>(null);

  const refresh = useCallback(() => {
    // A failed read keeps the last answer.
    readPermission().then(setPermission, () => undefined);
  }, []);

  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return permission;
}
