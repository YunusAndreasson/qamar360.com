import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * What a scroll view must add below its last child, beyond what the platform already adds.
 *
 * On iOS that is nothing: `AppScreen`, the day's list and Discover all set
 * `contentInsetAdjustmentBehavior="automatic"`, so UIKit already grows the inset by the home
 * indicator, and adding it again leaves a dead band under every screen's last card. Android adjusts
 * nothing, and draws the app under its navigation bar, so there the bar's height is added by hand.
 */
export function useScrollBottomInset(): number {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'android' ? bottom : 0;
}
