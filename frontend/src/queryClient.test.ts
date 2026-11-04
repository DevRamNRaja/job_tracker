import { describe, expect, it } from 'vitest'

import { ApiError } from './api/errors'
import { shouldRetry } from './queryClient'

describe('shouldRetry', () => {
  it('never retries a 4xx answer', () => {
    expect(shouldRetry(0, new ApiError(404, 'Not found'))).toBe(false)
    expect(shouldRetry(0, new ApiError(401, 'Expired'))).toBe(false)
  })

  it('retries network and server failures twice', () => {
    const offline = new ApiError(0, 'Cannot reach the server')
    const serverError = new ApiError(503, 'Unavailable')

    expect(shouldRetry(0, offline)).toBe(true)
    expect(shouldRetry(1, serverError)).toBe(true)
    expect(shouldRetry(2, offline)).toBe(false)
  })

  it('retries unexpected errors the same way', () => {
    expect(shouldRetry(0, new Error('boom'))).toBe(true)
    expect(shouldRetry(2, new Error('boom'))).toBe(false)
  })
})
