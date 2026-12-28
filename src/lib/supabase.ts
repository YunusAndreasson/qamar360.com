import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Database } from '@/lib/database.types';
import { getWebStorage, readStoredJSON } from '@/lib/web-storage';

import type { Session } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. ' +
      'Copy .env.example to .env and fill in the values.',
  );
}

// The same key supabase-js derives by default, named here so the stored session can be read
// back below. Changing it would sign every install out.
const STORAGE_KEY = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

/**
 * The session on disk, expired or not. When a refresh fails only because the network or the
 * auth server is away, supabase-js keeps the session stored but reports none; that is still a
 * signed-in person. A refresh the server *rejects* removes it, so this never outlives a sign-out.
 */
export function readStoredSession(): Session | null {
  const stored = readStoredJSON<Session>(STORAGE_KEY);
  return stored?.refresh_token && stored.user ? stored : null;
}

/**
 * While the stored token cannot be refreshed, supabase-js sends data requests with the anon key.
 * Row-level security answers those with empty rows rather than an error, which would read as an
 * emptied account and overwrite the cached day. Fail them as the offline requests they are.
 */
const guardedFetch: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (
    /\/(rest|storage|functions)\/v1\//.test(url) &&
    new Headers(init?.headers).get('Authorization') === `Bearer ${supabasePublishableKey}` &&
    readStoredSession() !== null
  ) {
    return Promise.reject(new TypeError('Network request failed'));
  }
  return fetch(input, init);
};

export const supabase = createClient<Database>(supabaseUrl, supabasePublishableKey, {
  global: { fetch: guardedFetch },
  auth: {
    storageKey: STORAGE_KEY,
    storage: getWebStorage(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Supabase's React Native guidance: drive token auto-refresh by app foreground
// state (on top of `autoRefreshToken`). Stop refreshing in the background,
// resume on return to foreground.
if (AppState.currentState === 'active') {
  void supabase.auth.startAutoRefresh();
}

AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    void supabase.auth.startAutoRefresh();
  } else {
    void supabase.auth.stopAutoRefresh();
  }
});
