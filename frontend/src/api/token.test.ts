import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TOKEN_KEY, clearToken, getToken, setToken, subscribeToTokenChanges } from './token'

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

describe('subscribeToTokenChanges', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  function fireStorageEvent(key: string | null) {
    window.dispatchEvent(new StorageEvent('storage', { key }))
  }

  it('reports the current token when another tab changes it', () => {
    const callback = vi.fn()
    const unsubscribe = subscribeToTokenChanges(callback)

    setToken('from-other-tab')
    fireStorageEvent(TOKEN_KEY)
    clearToken()
    fireStorageEvent(null)

    expect(callback.mock.calls).toEqual([['from-other-tab'], [null]])
    unsubscribe()
  })

  it('ignores changes to other storage keys', () => {
    const callback = vi.fn()
    const unsubscribe = subscribeToTokenChanges(callback)

    fireStorageEvent('some.other.key')

    expect(callback).not.toHaveBeenCalled()
    unsubscribe()
  })

  it('stops calling back after unsubscribe', () => {
    const callback = vi.fn()
    const unsubscribe = subscribeToTokenChanges(callback)

    unsubscribe()
    fireStorageEvent(TOKEN_KEY)

    expect(callback).not.toHaveBeenCalled()
  })
})
