/** Every fact the site states about who runs Qamar360 and where to reach them, named once. */
export const Site = {
  name: 'Qamar360',
  url: 'https://qamar360.com',
  provider: 'Yunus Andreasson',
  country: 'Sweden',
  email: 'contact@qamar360.com',
  instagram: 'https://www.instagram.com/qamar360com/',
  x: 'https://x.com/Qamar360Com',
  // The maker's own GitHub, where the app's code is public.
  github: 'https://github.com/YunusAndreasson',
  // The maker credit: the person who makes Qamar360, and his own site.
  maker: { name: 'Yunus Andreasson', url: 'https://andreassonphoto.com' },
  // Where the app is on sale, per store (docs/website-plan.md, section 7). A store stays null until
  // its listing is live: a badge that leads to a missing listing is a broken promise. The App Store
  // listing (app id 6797297008) is in review since 2026-12-20.
  stores: {
    appStore: null as string | null,
    googlePlay: 'https://play.google.com/store/apps/details?id=com.qamar360.app' as string | null,
  },
} as const

/** The date the privacy policy, terms and support page last changed. */
export const DOCS_UPDATED = '15 November 2026'
