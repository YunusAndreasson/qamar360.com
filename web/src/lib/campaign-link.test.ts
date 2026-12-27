import { expect, test } from 'vitest'
import { campaignLink } from './campaign-link'

const play = 'https://play.google.com/store/apps/details?id=example.app'
const tags = 'utm_source=facebook&utm_medium=social&utm_campaign=facebook-bio'

test('keeps the first campaign tags and excludes unrelated fields', () => {
  const link = new URL(campaignLink(play, '?' + tags + '&utm_source=other&fbclid=discard&install_id=private'))
  expect(link.searchParams.get('id')).toBe('example.app')
  expect(link.searchParams.get('referrer')).toBe(tags)
  expect([...link.searchParams.keys()]).toEqual(['id', 'referrer'])
})

test('leaves untagged and unsafe links alone', () => {
  for (const query of ['', '?fbclid=discard', '?utm_campaign=x%26id%3Dother', '?utm_campaign=a%40b.com']) {
    expect(campaignLink(play, query)).toBe(play)
  }
})
