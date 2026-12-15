/**
 * The app's confirmation email links to the auth server, which sends the reader on to this site's
 * home page with the outcome in the URL fragment. This reads it, so the page can say what happened.
 */
export type AuthLanding = 'confirmed' | 'expired'

export function authLanding(hash: string): AuthLanding | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  if (params.get('error_code') === 'otp_expired') return 'expired'
  if (params.get('access_token') && params.get('type') === 'signup') return 'confirmed'
  return null
}
