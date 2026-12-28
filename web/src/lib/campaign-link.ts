// Carry only Marketer's campaign fields on this page. Never forward the query wholesale.
export function campaignLink(href: string, search: string): string {
  const params = new URLSearchParams(search)
  const tags = new URLSearchParams()
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) {
    const value = params.get(key)
    if (value && /^[a-z0-9][a-z0-9-]{0,99}$/.test(value)) tags.set(key, value)
  }
  const campaign = tags.get('utm_campaign')
  if (!campaign) return href
  const url = new URL(href)
  if (url.hostname !== 'play.google.com') return href
  url.searchParams.set('referrer', tags.toString())
  return url.href
}
