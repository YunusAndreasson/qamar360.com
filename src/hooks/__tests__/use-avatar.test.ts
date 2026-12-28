/** The next screen to show the photo opens on it, rather than on the monogram while it reads. */
import { expect, it, jest } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

import { useAvatar } from '@/hooks/use-avatar';

let mockUser = 'user-1';
const mockSign = jest.fn(async (path: string) => `https://signed/${path}`);

jest.mock('@/hooks/use-auth', () => ({ useAuth: () => ({ user: { id: mockUser } }) }));
jest.mock('@/lib/avatar', () => ({
  signedPhotoUrl: (path: string) => mockSign(path),
  deletePhoto: async () => {},
  pickPhoto: async () => null,
  uploadPhoto: async () => 'new',
}));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { avatar_path: 'a.jpg' }, error: null }) }) }) }),
  },
}));
// The refresh alone, once on mount: focus and the day's turn are beside the point here.
jest.mock('@/hooks/use-refresh-lifecycle', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports
  const { useEffect } = require('react') as typeof import('react');
  return {
    useRefreshLifecycle: (_user: string, refresh: () => Promise<void>) => useEffect(() => void refresh(), [refresh]),
  };
});

it('starts from what the last one showed, without signing the same photo again', async () => {
  const first = await renderHook(() => useAvatar());
  await act(async () => {});
  expect(first.result.current.url).toBe('https://signed/a.jpg');

  const seen: (string | null)[] = [];
  await renderHook(() => {
    const avatar = useAvatar();
    seen.push(avatar.url);
    return avatar;
  });
  await act(async () => {});
  expect(seen[0]).toBe('https://signed/a.jpg');
  expect(mockSign).toHaveBeenCalledTimes(1);
});

it('never starts from another account’s photo', async () => {
  mockUser = 'user-2';
  const seen: (string | null)[] = [];
  await renderHook(() => {
    seen.push(useAvatar().url);
  });
  expect(seen[0]).toBeNull();
});
