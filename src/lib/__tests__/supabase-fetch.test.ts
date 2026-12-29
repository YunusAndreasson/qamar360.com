/** Every request ends: on a network that never answers, at the time limit. */
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';

let mockFetch: typeof fetch | undefined;
jest.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, _key: string, options: { global: { fetch: typeof fetch } }) => {
    mockFetch = options.global.fetch;
    return { auth: { startAutoRefresh: async () => {}, stopAutoRefresh: async () => {} } };
  },
}));
jest.mock('react-native-url-polyfill/auto', () => ({}));
jest.mock('@/lib/web-storage', () => ({ getWebStorage: () => undefined, readStoredJSON: () => null }));

const realFetch = globalThis.fetch;
const signals: AbortSignal[] = [];
const hang = (_input: unknown, init?: RequestInit) => {
  signals.push(init!.signal!);
  return new Promise<Response>(() => {});
};

beforeEach(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://project.example.test';
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'public-key';
  signals.length = 0;
  jest.useFakeTimers();
  jest.isolateModules(() => { jest.requireActual('@/lib/supabase'); });
  globalThis.fetch = hang;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  jest.useRealTimers();
});

const outcome = (url: string, init?: RequestInit) => {
  const result = { error: null as Error | null };
  mockFetch!(url, init).catch((error: unknown) => { result.error = error as Error; });
  return result;
};

it.each([
  ['https://project.example.test/rest/v1/habits', 15_000],
  ['https://project.example.test/auth/v1/token', 15_000],
  ['https://project.example.test/storage/v1/object/avatars/a', 60_000],
  ['https://project.example.test/functions/v1/delete-account', 60_000],
])('%s gives up after %i ms', async (url, limit) => {
  const result = outcome(url);
  await jest.advanceTimersByTimeAsync(limit - 1);
  expect(result.error).toBeNull();
  await jest.advanceTimersByTimeAsync(1);
  // An abort by name: postgrest-js tries a read that failed any other way three more times.
  expect(result.error?.name).toBe('AbortError');
  expect(signals[0]!.aborted).toBe(true);
});

it('passes on the abort of the caller, and an answer', async () => {
  const caller = new AbortController();
  outcome('https://project.example.test/rest/v1/habits', { signal: caller.signal });
  expect(signals[0]!.aborted).toBe(false);
  caller.abort();
  expect(signals[0]!.aborted).toBe(true);
  const answer = {} as Response;
  globalThis.fetch = (async () => answer);
  await expect(mockFetch!('https://project.example.test/rest/v1/habits')).resolves.toBe(answer);
});
