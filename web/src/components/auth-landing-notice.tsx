import { useEffect, useState } from 'react'

import { type AuthLanding, authLanding } from '#/lib/auth-landing'

const WORDS: Record<AuthLanding, string> = {
  confirmed: 'Your email is confirmed. Open Qamar360 and sign in.',
  expired:
    'That link has expired or was already used. Open Qamar360 and try signing in; if it asks you to confirm, send the email again.',
}

export function AuthLandingNotice() {
  const [landing, setLanding] = useState<AuthLanding | null>(null)

  useEffect(() => {
    const found = authLanding(window.location.hash)
    if (!found) return
    setLanding(found)
    // The fragment carries session tokens nothing here uses: out of the address bar and history.
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])

  return landing ? (
    <p className="auth-notice" role="status">
      {WORDS[landing]}
    </p>
  ) : null
}
