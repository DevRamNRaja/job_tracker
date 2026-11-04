import { describe, expect, it } from 'vitest'

import { getRedirectTarget } from './redirect'

describe('getRedirectTarget', () => {
  it('returns the requested path with its filters', () => {
    expect(getRedirectTarget({ from: '/?status=APPLIED&page=2' })).toBe('/?status=APPLIED&page=2')
  })

  it('falls back to the start page without a usable value', () => {
    expect(getRedirectTarget(null)).toBe('/')
    expect(getRedirectTarget({})).toBe('/')
    expect(getRedirectTarget({ from: 42 })).toBe('/')
  })

  it('never leaves the app (open redirect)', () => {
    expect(getRedirectTarget({ from: 'https://evil.example' })).toBe('/')
    expect(getRedirectTarget({ from: '//evil.example' })).toBe('/')
    expect(getRedirectTarget({ from: '/\\evil.example' })).toBe('/')
  })
})
