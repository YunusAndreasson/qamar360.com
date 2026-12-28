import { Platform } from 'react-native';

/**
 * Every external URL the app surfaces, named once so a link is defined in a single place (Settings,
 * its About screen and the {@link SocialLinks} row read from here). All but `rate` open in an in-app
 * browser via `expo-web-browser`, so they must be `https://` URLs.
 */
export const Links = {
  privacy: 'https://qamar360.com/privacy',
  terms: 'https://qamar360.com/terms',
  support: 'https://qamar360.com/support',

  // The product's own online presence — the site and the official social accounts.
  website: 'https://qamar360.com',
  instagram: 'https://www.instagram.com/qamar360com/',
  x: 'https://x.com/Qamar360Com',

  // The maker: the byline names him and links his own site, as qamar360.com's footer does.
  maker: 'https://andreassonphoto.com',

  /**
   * The store's own page to rate the app on; `null` draws no row. Not the system's review prompt,
   * which is rationed and may show nothing when a button asks for it. iOS stays `null` until the App
   * Store listing is live, then `https://apps.apple.com/app/id<id>?action=write-review`.
   */
  rate: Platform.OS === 'android' ? 'https://play.google.com/store/apps/details?id=com.qamar360.app' : null,
} as const;
