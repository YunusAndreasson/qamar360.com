import { HeadContent, Link, Scripts, createRootRoute } from '@tanstack/react-router'

import { AuthLandingNotice } from '#/components/auth-landing-notice'
import { SiteFooter, SiteHeader } from '#/components/site-chrome'
import { Starfield } from '#/components/starfield'
import interFont from '#/fonts/inter-4.1.1.woff2?url'
import { Site } from '#/site'
import siteCss from '#/site.css?url'

/** What a search result or a shared link reads: the page's headline and its lede. */
const TITLE = `${Site.name}: Sunnah habit tracker for daily prayers`
const DESCRIPTION =
  'A habit tracker for the Sunnah. Add small acts to the prayers you already pray, and see how much of each Hijri month you have kept. Free, with no ads.'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      // The site is night only; match the browser chrome to it.
      { name: 'theme-color', content: '#060910' },
      { name: 'color-scheme', content: 'dark' },
      { name: 'author', content: Site.provider },
      // The app's own X account names the card; the maker is credited beside it.
      { name: 'twitter:site', content: `@${Site.x.split('/').pop()}` },
      { name: 'twitter:creator', content: '@YunusAndreasson' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { property: 'og:type', content: 'website' },
      { property: 'og:image', content: `${Site.url}/og.jpg` },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'The moon inside Qamar360’s month orbit, filled to 108°, beside the words “Keep the Sunnah by the sun and the moon.”' },
      { property: 'og:site_name', content: Site.name },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
    ],
    links: [
      { rel: 'describedby', type: 'text/plain', href: '/llms.txt' },
      { rel: 'sitemap', type: 'application/xml', href: '/sitemap.xml' },
      // The one font file, fetched alongside the stylesheet rather than after it. Vite fingerprints
      // it, so it can be cached for good (`public/_headers`) and a re-cut font gets a new name.
      { rel: 'preload', href: interFont, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: siteCss },
      // The app's icon (assets/logo/qamar-icon.svg): the SVG for tabs, the .ico for whatever asks for
      // /favicon.ico (sized, so browsers that read SVG prefer it), a 180px tile for iOS home
      // screens, and the manifest's 192/512 and maskable icons for Android.
      // `?v=` names the drawing: browsers keep a favicon in their own cache past any header, so a
      // redrawn icon needs a new address to be fetched at all. Bump it when the icon changes.
      { rel: 'icon', href: '/favicon.ico?v=2', sizes: '32x32' },
      { rel: 'icon', href: '/favicon.svg?v=2', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
    scripts: [
      // Qamar360 itself and its own accounts, so search engines read the site, the Instagram and
      // the X account as one thing rather than three that share a name.
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Organization',
          '@id': `${Site.url}/#organization`,
          name: Site.name,
          url: Site.url,
          logo: { '@type': 'ImageObject', url: `${Site.url}/icon-512.png` },
          sameAs: [Site.instagram, Site.x],
          founder: { '@id': 'https://andreassonphoto.com/#person' },
        }),
      },
      // What the site is about, for search engines: the app, with no rating or price it hasn't got.
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'MobileApplication',
          name: Site.name,
          url: Site.url,
          description: DESCRIPTION,
          applicationCategory: 'LifestyleApplication',
          operatingSystem: 'iOS, Android',
          author: { '@id': 'https://andreassonphoto.com/#person' },
          publisher: { '@id': `${Site.url}/#organization` },
        }),
      },
      // Person JSON-LD — identical @id across every one of the maker's sites so search engines
      // resolve them to one entity.
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Person',
          '@id': 'https://andreassonphoto.com/#person',
          name: 'Yunus Andreasson',
          alternateName: ['Jonas Yūnus Andrèasson'],
          url: 'https://andreassonphoto.com',
          sameAs: [
            'https://github.com/YunusAndreasson',
            'https://x.com/YunusAndreasson',
            'https://www.instagram.com/andreasson.photo/',
            'https://www.linkedin.com/in/yunusandreasson/',
          ],
        }),
      },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        {/* Cloudflare Web Analytics, installed by hand (Cloudflare's auto-injection doesn't reach the
            site). Cookieless and keeps no personal data, as the privacy policy's "This website" says. */}
        <script
          defer
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon='{"token": "099dd356461446cd8efe8c09bcc63b43"}'
        />
      </head>
      <body>
        <Starfield />
        <div className="horizon" aria-hidden />
        <AuthLandingNotice />
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return (
    <div className="doc-page holding-page">
      <SiteHeader />
      <main className="holding">
        <h1>Nothing here.</h1>
        <p className="holding-lede">
          This address leads nowhere. <Link to="/">Go to the home page</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
