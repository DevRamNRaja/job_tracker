import { describe, expect, it } from 'vitest'

import {
  ApiError,
  SERVER_ERROR_MESSAGE,
  UNKNOWN_ERROR_MESSAGE,
  VALIDATION_ERROR_MESSAGE,
  toApiError,
} from './errors'

describe('toApiError', () => {
  it('uses the message of an app error', () => {
    const error = toApiError(409, { detail: 'Email already registered' })

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(409)
    expect(error.message).toBe('Email already registered')
    expect(error.fieldErrors).toEqual([])
  })

  it('turns a 422 list into field errors without the location prefix', () => {
    const error = toApiError(422, {
      detail: [
        { loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' },
        { loc: ['query', 'limit'], msg: 'Input should be less than or equal to 100', type: 'x' },
      ],
    })

    expect(error.message).toBe(VALIDATION_ERROR_MESSAGE)
    expect(error.fieldErrors).toEqual([
      { field: 'email', message: 'value is not a valid email address' },
      { field: 'limit', message: 'Input should be less than or equal to 100' },
    ])
  })

  it('removes the "Value error, " prefix from our own validator messages', () => {
    const error = toApiError(422, {
      detail: [
        {
          loc: ['body', 'password'],
          msg: 'Value error, Password must contain a digit',
          type: 'value_error',
        },
      ],
    })

    expect(error.fieldErrors).toEqual([
      { field: 'password', message: 'Password must contain a digit' },
    ])
  })

  it('joins nested locations and keeps whole-body errors as an empty field', () => {
    const error = toApiError(422, {
      detail: [
        { loc: ['body', 'items', 0, 'name'], msg: 'Field required', type: 'missing' },
        { loc: ['body'], msg: 'Invalid JSON', type: 'json_invalid' },
      ],
    })

    expect(error.fieldErrors).toEqual([
      { field: 'items.0.name', message: 'Field required' },
      { field: '', message: 'Invalid JSON' },
    ])
  })

  it('skips list entries that do not have the expected shape', () => {
    const error = toApiError(422, { detail: [{ msg: 'no loc' }, 'just text'] })

    expect(error.fieldErrors).toEqual([])
  })

  it('uses a server message for 5xx without a usable body', () => {
    expect(toApiError(500, undefined).message).toBe(SERVER_ERROR_MESSAGE)
    expect(toApiError(503, '<html>Service Unavailable</html>').message).toBe(SERVER_ERROR_MESSAGE)
  })

  it('uses a generic message for 4xx without a usable body', () => {
    expect(toApiError(400, { unexpected: true }).message).toBe(UNKNOWN_ERROR_MESSAGE)
  })
})
