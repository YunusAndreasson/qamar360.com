import { describe, expect, it } from 'vitest'

import { authLanding } from './auth-landing'

describe('authLanding', () => {
  it('reads a confirmed sign-up', () => {
    expect(authLanding('#access_token=a&refresh_token=b&type=signup')).toBe('confirmed')
  })

  it('reads a spent or expired link', () => {
    expect(authLanding('#error=access_denied&error_code=otp_expired')).toBe('expired')
  })

  it('leaves ordinary anchors alone', () => {
    expect(authLanding('')).toBeNull()
    expect(authLanding('#year-title')).toBeNull()
  })
})
