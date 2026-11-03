import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearToken, getToken, setToken } from './token'

describe('token storage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('stores, reads and clears the token', () => {
    expect(getToken()).toBeNull()

    setToken('abc123')
    expect(getToken()).toBe('abc123')

    clearToken()
    expect(getToken()).toBeNull()
  })

  it('does not crash when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('Access denied', 'SecurityError')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked)

    expect(() => setToken('abc123')).not.toThrow()
    expect(getToken()).toBeNull()
    expect(() => clearToken()).not.toThrow()
  })
})
