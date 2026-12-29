import { createFileRoute, useHydrated, useLocation } from '@tanstack/react-router'

import { NotificationCard } from '#/components/notification-card'
import { Orbit } from '#/components/orbit'
import { Photo } from '#/components/photo'
import { SiteFooter, SiteHeader } from '#/components/site-chrome'
import { type Act, StackCard } from '#/components/stack-card'
import { campaignLink } from '#/lib/campaign-link'
import { Site } from '#/site'

/**
 * The download page: the opening, three things the app does, each beside the piece of the app that
 * does it, and the call again. It says the plain thing and shows it; it tells no story, and nothing
 * is pinned or played by the scroll (user call, 2026-12-21). Rules: docs/website-plan.md. The call to
 * action links only to the stores where the app is on sale (`Site.stores`).
 */
export const Route = createFileRoute('/')({
  head: () => ({
    scripts: [
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: Site.name,
          url: Site.url,
        }),
      },
    ],
    meta: [{ property: 'og:url', content: Site.url }],
    links: [{ rel: 'canonical', href: Site.url }],
  }),
  component: Home,
})

/** The call to action: the official badge of each store the app is on sale in, and one quiet line
 *  for the stores it is still coming to. */
function GetTheApp() {
  const search = useLocation({ select: (location) => location.searchStr })
  // The page is prerendered without a query, and hydration never corrects an href that differs.
  const hydrated = useHydrated()
  const { appStore, googlePlay } = Site.stores
  const comingTo = [appStore ? null : 'iPhone', googlePlay ? null : 'Android'].filter(Boolean).join(' and ')
  return (
    <div className="coming get-app">
      {appStore && (
        <a className="store-badge app-store" href={appStore}>
          <img src="/images/app-store-badge.svg" width={120} height={40} alt="Download on the App Store" />
        </a>
      )}
      {googlePlay && (
        <a className="store-badge" href={campaignLink(googlePlay, hydrated ? search : '')}>
          <img src="/images/google-play-badge.png" width={646} height={250} alt="Get it on Google Play" />
        </a>
      )}
      {comingTo && <span className="get-app-note">Coming to {comingTo}</span>}
    </div>
  )
}

/** The opening's month: every act kept up to the evening of the 10th, when most of the moon is lit and
 *  craters still stand along its shadow. An example, not tonight's moon, which is all but dark for some
 *  days of every month. */
const OPENING = { day: 10, month: 'Shaʿbān', degrees: 108 }

/** The page's first picture, and the app's: a month's orbit filling round the real moon. The moon is a
 *  still (`scripts/moon-still.py`), so it is sharp at this size and needs no script. */
function OpeningOrbit() {
  return (
    <figure
      className="hero-sky"
      role="img"
      aria-label={`The moon on the evening of ${OPENING.day} ${OPENING.month}, inside the month’s orbit, filled to ${OPENING.degrees}°.`}
    >
      <Orbit className="hero-orbit" degrees={OPENING.degrees}>
        <Photo
          name="moon-hero"
          widths={[480, 800, 1400]}
          sizes="(min-width: 900px) min(58vh, 33vw), min(70vw, 42vh)"
          alt=""
          priority
        />
      </Orbit>
      <p className="month-reading hero-reading" aria-hidden>
        <span className="month-degrees">{OPENING.degrees}°</span>
        <span className="month-day">
          {OPENING.day} {OPENING.month}
        </span>
      </p>
    </figure>
  )
}

/** The first acts of the app's own Fajr stack (`src/constants/curated-stacks.ts`), named as the app
 *  names them, their sources checked on sunnah.com. */
const FAJR: Act[] = [
  { name: 'Prayed two rakʿah before Fajr', source: 'Muslim 725' },
  { name: 'Prayed Fajr on time', source: 'Bukhari 527' },
  { name: 'Said the morning adhkār', source: 'Qurʾān 33:41–42' },
  { name: 'Read 1 page of Qurʾān', source: 'Muslim 804' },
]

/** A month's four lunar updates, worded as the app words them (`src/lib/lunar-update.ts`), for a
 *  30-day Shaʿbān with every act kept. */
const UPDATES = [
  { title: 'New moon · 1 Shaʿbān', body: 'Shaʿbān begins. 360° ahead of you. The first crescent is out.' },
  { title: 'First quarter · 8 Shaʿbān', body: 'A quarter of Shaʿbān is behind you. You’re at 84°. The moon is up now.' },
  { title: 'Full moon · 15 Shaʿbān', body: 'The White Days, and Shaʿbān half gone. You’re at 168°. The moon is up now.' },
  { title: 'Last quarter · 22 Shaʿbān', body: '9 nights left in Shaʿbān. You’re at 252°.' },
]

function Home() {
  return (
    <div className="landing">
      <SiteHeader overlay />
      <main>
        <section className="hero">
          <OpeningOrbit />
          <div className="hero-words">
            {/* Three lines, broken where the sense breaks: the Sunnah, then the sun, then the moon. */}
            <h1>
              <span>Keep the Sunnah</span> <span>by the sun</span> <span>and the&nbsp;moon.</span>
            </h1>
            <p className="hero-lede">
              A habit tracker for the Sunnah. Add small acts to the prayers you already pray, and see how much of each Hijri
              month you have&nbsp;kept.
            </p>
            <GetTheApp />
          </div>
        </section>

        <section className="feature">
          <div className="feature-words">
            <h2>Add small acts to each&nbsp;prayer</h2>
            <p>
              Pick from the acts Qamar360 suggests, or write your own. Tick each one when it is&nbsp;done.
            </p>
            <p className="cite">
              “The most beloved deed to Allah is the most regular and constant, even if it were&nbsp;little.”
              <cite>Bukhari 6464</cite>
            </p>
          </div>
          <div className="feature-show">
            <StackCard name="Fajr" acts={FAJR} start={2} />
          </div>
        </section>

        <section className="feature">
          <div className="feature-words">
            <h2>A full month is&nbsp;360°</h2>
            <p>
              Every act you tick moves the ring further around the moon. If you miss a day, the days you kept
              still&nbsp;count.
            </p>
            <p>Below it are the other months of the Hijri year, and every month since you&nbsp;started.</p>
          </div>
          <div className="feature-show">
            <div className="phone">
              <Photo
                name="hero-screen"
                widths={[360, 600, 900]}
                sizes="(min-width: 900px) 420px, min(72vw, 300px)"
                alt="Qamar360’s Progress on 3 Jumādā al-Thānī: the month’s orbit at 32° round a thin crescent moon, the Hijri year as twelve orbits, and a chart of every month so far."
              />
            </div>
          </div>
        </section>

        <section className="feature">
          <div className="feature-words">
            <h2>Four notifications a&nbsp;month</h2>
            <p>One at each quarter of the moon, if you turn them on. Qamar360 does not send daily&nbsp;reminders.</p>
          </div>
          <div className="feature-show">
            <ul className="updates">
              {UPDATES.map((update) => (
                <li key={update.title}>
                  <NotificationCard title={update.title} body={update.body} />
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="close">
          <h2>Get Qamar360</h2>
          <GetTheApp />
          {/* As the terms and the privacy policy say. */}
          <p className="close-note">Free, with no&nbsp;ads.</p>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
