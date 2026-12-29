// Error reporting first, so it is listening before any other module runs.
// eslint-disable-next-line import/order
import { navigationIntegration } from '@/lib/sentry';

import * as Sentry from '@sentry/react-native';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useNavigationContainerRef,
  usePathname,
  useRouter,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { reloadAsync, useUpdates } from 'expo-updates';
import { useEffect, useEffectEvent, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MaterialSymbolsFont } from '@/components/app-icon';
import { DayCompleteProvider } from '@/components/day-complete';
import { ToastProvider, useToast } from '@/components/toast';
import { ANALYTICS_EVENTS } from '@/constants/analytics';
import { FontAssets } from '@/constants/fonts';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { CatalogProvider } from '@/hooks/use-catalog';
import { SkyProvider } from '@/hooks/use-sky';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';
import { analytics } from '@/lib/analytics';
import {
  configureNotifications,
  scheduleLunarUpdates,
  setAppBadgeCount,
  subscribeToUpdateTaps,
  syncNotificationsEnabled,
} from '@/lib/notifications';
import { initPreferences } from '@/lib/preferences';
import { useWidgetCalendar } from '@/widgets/widget-sync';

// expo-router renders this in place of the whole layout, providers included, when the tree throws.
export { AppErrorBoundary as ErrorBoundary } from '@/components/app-error-boundary';

void SplashScreen.preventAutoHideAsync().catch(() => {});
// `duration` is Android's fade from the mark to the app. iOS has nothing to fade: its launch screen
// is the first screen's own ground (`fade: false`).
SplashScreen.setOptions({ fade: false, duration: 200 });

// Push the preferences that plain modules hold as their own state (the Hijri adjustment) before
// anything renders — the very first date the app formats must already carry the user's choice.
initPreferences();

export default Sentry.wrap(function RootLayout() {
  const navigationRef = useNavigationContainerRef();
  useEffect(() => {
    navigationIntegration.registerNavigationContainer(navigationRef);
  }, [navigationRef]);

  useEffect(() => {
    void configureNotifications();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <ToastProvider>
            <AuthProvider>
              <CatalogProvider>
                <DayCompleteProvider>
                  {/* One gravity sensor and one set of twinkle clocks for every sky in the app —
                      see the note in `use-sky.tsx` on what each screen owning its own used to cost. */}
                  <SkyProvider>
                    <RootNavigator />
                    <ScreenViews />
                    <AppOpens />
                    <ThemedChrome />
                    <UpdateReady />
                  </SkyProvider>
                </DayCompleteProvider>
              </CatalogProvider>
            </AuthProvider>
          </ToastProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
});

/** One anonymous `Screen Viewed` per route change. The path is static (no dynamic segments). */
function ScreenViews() {
  const pathname = usePathname();
  useEffect(() => {
    void analytics.track(ANALYTICS_EVENTS.SCREEN_VIEWED, { screen: pathname });
  }, [pathname]);
  return null;
}

/** Away at least this long, and coming back is an open of its own rather than a glance away (a
 *  permission dialog, the share sheet, a sign-in sheet all send the app to the background). */
const WARM_OPEN_AFTER_MS = 30_000;

/** The cold open is once per JS start, however often this effect re-runs. */
let coldOpenTracked = false;

/** `notifications_enabled` re-read first, so the open carries today's answer. */
const trackOpen = (launch: 'cold' | 'warm') =>
  void syncNotificationsEnabled().then(() => analytics.track(ANALYTICS_EVENTS.APP_OPENED, { launch }));

/**
 * The opens: `First Open` (and on Android `Install Attribution`) once per install, and `App Opened`
 * — the boards' "active" — once per JS start and again for every return from the background after
 * {@link WARM_OPEN_AFTER_MS}.
 *
 * Both wait for the session to be known (whether one was stored is what `existing_install` says)
 * and for the app to be in the foreground: a JS start the OS made in the background is not an open,
 * and the real one is counted when the app comes forward. Screen Viewed could never say this: it
 * fires on a route change, and a return to the screen you left changes no route.
 */
function AppOpens() {
  const { session, initialized } = useAuth();
  // Install Attribution after First Open: it is owed only by an install whose First Open said new.
  const firstOpen = useEffectEvent(
    () => void analytics.firstOpen(session !== null).then(() => analytics.attributeInstall()),
  );

  useEffect(() => {
    if (!initialized) return;
    firstOpen();
    let leftAt: number | null = null;
    const cameForward = () => {
      const away = leftAt;
      leftAt = null;
      if (!coldOpenTracked) {
        coldOpenTracked = true;
        trackOpen('cold');
      } else if (away !== null && Date.now() - away >= WARM_OPEN_AFTER_MS) trackOpen('warm');
      // A short trip away can still have been to the system's notification switch.
      else if (away !== null) void syncNotificationsEnabled();
    };
    if (AppState.currentState === 'active') cameForward();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt = Date.now();
      else if (state === 'active') cameForward();
    });
    return () => sub.remove();
  }, [initialized]);

  return null;
}

/**
 * Says so when a downloaded update is waiting, and offers the restart that applies it.
 *
 * Start with the installed bundle immediately. Expo downloads any update in the
 * background and applies it on the next launch unless the user restarts sooner.
 *
 * `isUpdatePending`, not `isUpdateAvailable` — pending means the bundle is already on the device,
 * so the restart is instant and works with the network gone. Available only means one exists.
 *
 * Offered rather than applied. Reloading is a cold start: it would take a half-typed to-do with it, and an app that restarts itself under the user's hands to install
 * something they never asked about is the behaviour people turn updates off over. The toast
 * carries the app's own action affordance and self-dismisses; declining costs nothing, because the
 * update applies on the next launch anyway.
 *
 * Fires once per app run: `isUpdatePending` stays true once set, and a repeating toast would be
 * nagging. Silent in development, where nothing is ever pending — `reloadAsync` throws outright
 * there, which is why it is caught rather than fired into the void: the app's rule is that a
 * failed action says so instead of disappearing into an unhandled rejection.
 */
function UpdateReady() {
  const { isUpdatePending } = useUpdates();
  const { show } = useToast();
  const announced = useRef(false);

  useEffect(() => {
    if (!isUpdatePending || announced.current) return;
    announced.current = true;
    show('Update ready', 'success', {
      label: 'Restart',
      onPress: () =>
        void reloadAsync().catch(() => show('Could not restart. Close and reopen the app.', 'danger')),
    });
  }, [isUpdatePending, show]);

  return null;
}

function ThemedChrome() {
  const scheme = useEffectiveScheme();
  const theme = useTheme();
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.background);
  }, [theme.background]);
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

function RootNavigator() {
  useWidgetCalendar();
  const { session, initialized } = useAuth();
  const router = useRouter();
  // Local-asset fonts resolve in milliseconds, well inside the auth gate's splash hold; on a
  // load error the app degrades to the system font rather than deadlocking the splash (the
  // same philosophy as AuthProvider's safety-net timeout). On Android the icon font loads with
  // them, so no glyph ever paints a frame before its font (see `AppIcon`).
  const [fontsLoaded, fontError] = useFonts(Platform.OS === 'android' ? { ...FontAssets, ...MaterialSymbolsFont } : FontAssets);
  const scheme = useEffectiveScheme();
  const theme = useTheme();

  // Splash stays up (it covers this branch) until the session is known and the fonts have
  // settled, then hides. `initialized` is guaranteed to flip within ~2.5s by AuthProvider's
  // safety-net timeout, so this never sticks even if getSession() hangs.
  const ready = initialized && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  // A sign-out made while the app was closed (a revoked session) never mounts the app, so
  // nothing there would clear the previous account's armed updates or icon badge.
  const signedOut = initialized && !session;
  useEffect(() => {
    if (!signedOut) return;
    void scheduleLunarUpdates([]);
    void setAppBadgeCount(0);
  }, [signedOut]);

  // Tapping a lunar update opens Progress: the banner is about the month, and that is where the
  // month is drawn. Gated on a mounted navigator and a session, so a cold-start tap can't navigate
  // before the app exists or land a signed-out user on a protected route.
  useEffect(() => {
    if (!ready || !session) return;
    return subscribeToUpdateTaps(() => router.navigate('/habits/progress'));
  }, [ready, session, router]);

  if (!ready) return null;

  // Feed the theme into React Navigation so the navigator container + screen
  // backgrounds are the app's background — otherwise the default theme paints
  // white behind screens during transitions.
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: theme.background,
      card: theme.background,
      text: theme.text,
      border: theme.border,
      primary: theme.accent,
      notification: theme.danger,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      {/* These are auth-gate transitions (open → app, sign in/out), not content
          navigation — cross-fade so the app *materialises* instead of sliding in from
          the right. Nested stacks (editor, discover, settings) keep their own push slide. */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background }, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
