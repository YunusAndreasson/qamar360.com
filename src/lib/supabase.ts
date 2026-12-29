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

/** No request may wait for ever: the platform's own fetch has no time limit at all. A photo, or an
 *  account being deleted, gets longer. */
const REQUEST_LIMIT_MS = 15_000;
const LONG_REQUEST_LIMIT_MS = 60_000;

/**
 * `fetch` with a time limit, over the caller's own signal. The timer is left running once the
 * headers are in, so a body that stalls is cut off too; after the last byte it aborts nothing.
 */
function timedFetch(input: Parameters<typeof fetch>[0], init: RequestInit | undefined, limit: number): Promise<Response> {
  const controller = new AbortController();
  const caller = init?.signal;
  const forward = () => controller.abort(caller?.reason);
  if (caller?.aborted) forward();
  else caller?.addEventListener('abort', forward, { once: true });
  const expired = new Promise<never>((_, reject) => {
    setTimeout(() => {
      // Named as an abort, or postgrest-js would try a read three more times.
      reject(Object.assign(new Error('Request timed out'), { name: 'AbortError' }));
      controller.abort();
    }, limit);
  });
  return Promise.race([fetch(input, { ...init, signal: controller.signal }), expired]);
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
  return timedFetch(input, init, /\/(storage|functions)\/v1\//.test(url) ? LONG_REQUEST_LIMIT_MS : REQUEST_LIMIT_MS);
};

/** The insert is already in the table under the id this device gave it: the network layer sent it
 *  twice, so the row was saved. */
export const DUPLICATE_ROW = '23505';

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
