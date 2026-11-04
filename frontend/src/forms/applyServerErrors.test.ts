import { describe, expect, it, vi } from 'vitest'

import { ApiError, UNKNOWN_ERROR_MESSAGE } from '../api/errors'
import { applyServerErrors } from './applyServerErrors'

interface Form {
  email: string
  password: string
}

const FIELDS = ['email', 'password'] as const

describe('applyServerErrors', () => {
  it('returns the message of an error without field details', () => {
    const setError = vi.fn()

    const message = applyServerErrors<Form>(
      new ApiError(401, 'Invalid email or password'),
      setError,
      FIELDS,
    )

    expect(message).toBe('Invalid email or password')
    expect(setError).not.toHaveBeenCalled()
  })

  it('puts field errors under matching inputs and returns null when all matched', () => {
    const setError = vi.fn()
    const error = new ApiError(422, 'Please check the highlighted fields.', [
      { field: 'email', message: 'value is not a valid email address' },
    ])

    const message = applyServerErrors<Form>(error, setError, FIELDS)

    expect(message).toBeNull()
    expect(setError).toHaveBeenCalledWith('email', {
      type: 'server',
      message: 'value is not a valid email address',
    })
  })

  it('returns errors for fields the form does not have', () => {
    const setError = vi.fn()
    const error = new ApiError(422, 'Please check the highlighted fields.', [
      { field: 'password', message: 'Too weak' },
      { field: '', message: 'Invalid JSON' },
    ])

    const message = applyServerErrors<Form>(error, setError, FIELDS)

    expect(message).toBe('Invalid JSON')
    expect(setError).toHaveBeenCalledOnce()
  })

  it('uses a generic message for unexpected errors', () => {
    expect(applyServerErrors<Form>(new Error('boom'), vi.fn(), FIELDS)).toBe(UNKNOWN_ERROR_MESSAGE)
  })
})
