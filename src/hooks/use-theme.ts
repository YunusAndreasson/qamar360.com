/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { useColorScheme } from 'react-native';

import { Colors, ContrastColors, type Theme } from '@/constants/theme';
import { useMoreContrast } from '@/hooks/use-more-contrast';
import { usePreference } from '@/lib/preferences';

/**
 * The effective `'light' | 'dark'` scheme after applying the user's appearance preference:
 * an explicit choice wins, otherwise we follow the OS (null/undefined → light).
 */
export function useEffectiveScheme(): 'light' | 'dark' {
  const scheme = useColorScheme();
  const appearance = usePreference('appearance');
  if (appearance === 'system') return scheme === 'dark' ? 'dark' : 'light';
  return appearance;
}

/** The palette to draw with: the scheme's, or its higher-contrast twin when the system asks for one. */
export function useTheme(): Theme {
  const scheme = useEffectiveScheme();
  return useMoreContrast() ? ContrastColors[scheme] : Colors[scheme];
}
