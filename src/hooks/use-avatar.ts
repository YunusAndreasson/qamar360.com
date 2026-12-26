import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useRefreshLifecycle } from '@/hooks/use-refresh-lifecycle';
import { deletePhoto, pickPhoto, signedPhotoUrl, uploadPhoto } from '@/lib/avatar';
import { todayLocalISO } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

/** {@link useRefreshLifecycle} insists on somewhere to report the first read landing; this hook has
 *  no use for it (see the call site). Module-level so it is stable across renders. */
const IGNORE_LOADING = () => {};

/** Re-sign a URL this old on the next refresh. The URL lives an hour (`SIGNED_URL_SECONDS` in
 *  lib/avatar), and Settings is mounted eagerly and never unmounts, so a URL minted at launch would
 *  otherwise outlive itself: the next load of it (a cache eviction, the sheet's larger image)
 *  fails and the photo drops back to the monogram. Ten minutes of margin over the hour. */
const RESIGN_AFTER_MS = 50 * 60 * 1000;

/** A photo as last shown: its key, its URL, and which key that URL was signed for and when. */
type Shown = { userId: string; path: string | null; url: string | null; signed: { path: string; at: number } | null };

/**
 * What the last of these showed. The next screen to hold one opens on it, where its own read would
 * still be running: Account would draw the monogram for a beat over a photo Settings had just
 * shown, and the photo sheet would offer no "Remove photo" to someone who plainly has one. The read
 * still runs and still wins.
 */
let lastShown: Shown | null = null;

/**
 * The user's photo, as Settings needs it: a URL to draw, and the two verbs that change it.
 *
 * Three screens hold one of these — Settings' first row, Account behind it, and the photo sheet —
 * and they stay in step through the ordinary focus refetch {@link useRefreshLifecycle} already gives every
 * read-only hook in the app: the sheet writes, dismisses, and the screen behind it re-reads on
 * regaining focus. What they share is only where each one starts ({@link lastShown}).
 *
 * The signed URL is minted per `path`, not per read. A focus refetch that re-signed an unchanged
 * photo would hand `<Image>` a URL it had never seen and make it fetch the same bytes again; the
 * `signedFor` ref is what keeps a refetch free once the photo is on screen.
 */
export function useAvatar() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [seed] = useState(() => (lastShown?.userId === userId ? lastShown : null));
  const [url, setUrl] = useState<string | null>(seed?.url ?? null);
  const [path, setPath] = useState<string | null>(seed?.path ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const todayRef = useRef(todayLocalISO());
  /** The key the URL in state was signed for, and when — see the note above. Recorded only once a
   *  URL actually came back: a sign that failed (a passing network error) has to be retried by the
   *  next refresh, not mistaken for a photo already on screen. */
  const signedFor = useRef(seed?.signed ?? null);

  useEffect(() => {
    if (userId) lastShown = { userId, path, url, signed: signedFor.current };
  }, [userId, path, url]);

  /** Mint and show a URL for `next`; `null` clears it. */
  const show = useCallback(async (next: string | null) => {
    if (!next) {
      signedFor.current = null;
      setUrl(null);
      return;
    }
    const signed = await signedPhotoUrl(next);
    if (signed) {
      signedFor.current = { path: next, at: Date.now() };
      setUrl(signed);
    } else if (signedFor.current?.path !== next) {
      // A failed early re-sign keeps the URL already showing (it has minutes left); only a photo
      // with no working URL at all falls back to the monogram.
      setUrl(null);
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) return;
    todayRef.current = todayLocalISO();
    const { data, error: readError } = await supabase
      .from('users')
      .select('avatar_path')
      .eq('id', userId)
      .single();
    if (readError) {
      // Deliberately quiet: a photo that won't load is not worth a red line across a screen the
      // user opened to change something else, and the monogram is a complete fallback.
      return;
    }
    const next = data.avatar_path;
    setPath(next);
    const held = signedFor.current;
    if (next && held?.path === next && Date.now() - held.at < RESIGN_AFTER_MS) return;
    await show(next);
  }, [userId, show]);

  // No loading gate. The monogram is not a spinner standing in for the photo, it is the other
  // complete answer — so there is nothing to withhold while the read is in flight, and Settings is
  // mounted eagerly with the rest of the tabs, which means the read has long since landed by the
  // time anyone looks at it.
  useRefreshLifecycle(userId, refresh, todayRef, IGNORE_LOADING);

  /** Point the row at a key and show it, minting the URL for the new object. */
  const adopt = useCallback(async (userIdValue: string, next: string | null) => {
    const { error: writeError } = await supabase
      .from('users')
      .update({ avatar_path: next })
      .eq('id', userIdValue);
    if (writeError) throw writeError;
    setPath(next);
    await show(next);
  }, [show]);

  /**
   * Pick a photo and make it the user's.
   *
   * Ordered so a failure is never worse than a no-op: the new object is uploaded first, the row is
   * moved onto it second, and only then is the old object deleted. Fail at step one and nothing
   * changed; fail at step two and the row still points at the photo that is still there.
   *
   * Resolves `true` when the photo changed, `false` when the user backed out of the picker — the
   * caller uses that to decide whether to dismiss.
   */
  const choose = useCallback(async (): Promise<boolean> => {
    if (!userId || busy) return false;
    setError(null);
    let photo;
    try {
      photo = await pickPhoto();
    } catch {
      setError('Could not open your photos.');
      return false;
    }
    if (!photo) return false;
    const previous = path;
    setBusy(true);
    try {
      const next = await uploadPhoto(userId, photo);
      await adopt(userId, next);
      if (previous && previous !== next) void deletePhoto(previous);
      return true;
    } catch {
      setError('Could not save your photo. Check your connection.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [adopt, busy, path, userId]);

  /** Drop the photo and go back to the monogram. The row is cleared before the object is deleted,
   *  for the same reason `choose` deletes last: a stranded object is recoverable, a row pointing
   *  at a deleted object is a screen that shows nothing and can't say why. */
  const remove = useCallback(async (): Promise<boolean> => {
    if (!userId || !path || busy) return false;
    setError(null);
    setBusy(true);
    try {
      const previous = path;
      await adopt(userId, null);
      void deletePhoto(previous);
      return true;
    } catch {
      setError('Could not remove your photo. Check your connection.');
      return false;
    } finally {
      setBusy(false);
    }
  }, [adopt, busy, path, userId]);

  // `path` doubles as the image's cache key: it is stable for as long as the photo is, and it
  // outlives the signed URL — so a relaunch redraws from disk instead of re-fetching the bytes
  // behind a freshly minted URL the cache has never seen.
  return { url, path, busy, error, choose, remove };
}
