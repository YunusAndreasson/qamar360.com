import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useAuth } from '@/hooks/use-auth';

// Root entry. expo-router needs a leaf for "/" — without it, launching at
// `qamar360:///` lands on the "Unmatched Route" screen. Send "/" to the first
// real screen based on auth; the Stack.Protected guards in _layout keep the
// groups themselves protected.
export default function Index() {
  const { session, initialized } = useAuth();
  const router = useRouter();
  const href = session ? '/habits' : '/sign-in';

  // Also the landing when a sign-in or sign-out flips those guards, and then this screen
  // mounts in the same commit that changes the navigator. `<Redirect>` navigates from that
  // commit and the move is dropped, leaving a blank screen; one tick later it lands.
  useEffect(() => {
    if (!initialized) return;
    const timer = setTimeout(() => router.replace(href), 0);
    return () => clearTimeout(timer);
  }, [initialized, href, router]);

  return null;
}
