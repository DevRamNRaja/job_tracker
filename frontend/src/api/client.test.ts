import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createApiClient, setUnauthorizedHandler, unwrap } from './client'
import { ApiError, NETWORK_ERROR_MESSAGE, SERVER_ERROR_MESSAGE } from './errors'
import { getToken, setToken } from './token'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

type FetchFn = (request: Request) => Promise<Response>

/** A fake fetch that records the request and returns the given response (or throws). */
function fakeFetch(result: Response | Error | DOMException) {
  return vi.fn<FetchFn>(async () => {
    if (result instanceof Response) {
      return result
    }
    throw result
  })
}

async function getMe(fetchImpl: FetchFn) {
  const api = createApiClient(fetchImpl)
  return unwrap(await api.GET('/api/v1/auth/me'))
}

/** Runs the call and returns the ApiError it throws (fails the test if it does not throw one). */
async function expectApiError(call: Promise<unknown>): Promise<ApiError> {
  const error = await call.then(
    () => undefined,
    (thrown: unknown) => thrown,
  )
  expect(error).toBeInstanceOf(ApiError)
  return error as ApiError
}

describe('api client', () => {
  const onUnauthorized = vi.fn()

  beforeEach(() => {
    localStorage.clear()
    onUnauthorized.mockClear()
    setUnauthorizedHandler(onUnauthorized)
  })

  afterEach(() => {
    setUnauthorizedHandler(() => {})
  })

  it('sends the stored token as a Bearer header', async () => {
    setToken('abc123')
    const fetchMock = fakeFetch(jsonResponse(200, {}))

    await getMe(fetchMock)

    const request = fetchMock.mock.calls[0][0]
    expect(request.headers.get('Authorization')).toBe('Bearer abc123')
  })

  it('sends no Authorization header when logged out', async () => {
    const fetchMock = fakeFetch(jsonResponse(200, {}))

    await getMe(fetchMock)

    const request = fetchMock.mock.calls[0][0]
    expect(request.headers.has('Authorization')).toBe(false)
  })

  it('calls the same-origin /api URL', async () => {
    const fetchMock = fakeFetch(jsonResponse(200, {}))

    await getMe(fetchMock)

    const request = fetchMock.mock.calls[0][0]
    expect(request.url).toBe(`${window.location.origin}/api/v1/auth/me`)
  })

  it('returns the response data on success', async () => {
    const user = { email: 'ram@mail.com' }

    const result = await getMe(fakeFetch(jsonResponse(200, user)))

    expect(result).toEqual(user)
  })

  it('on 401 with a token: clears the token and reports the ended session', async () => {
    setToken('expired-token')
    const call = getMe(fakeFetch(jsonResponse(401, { detail: 'Token has expired' })))

    const error = await expectApiError(call)

    expect(error.status).toBe(401)
    expect(getToken()).toBeNull()
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('on 401 without a token (like a wrong login): keeps the message, no session handling', async () => {
    const call = getMe(fakeFetch(jsonResponse(401, { detail: 'Incorrect email or password' })))

    const error = await expectApiError(call)

    expect(error.status).toBe(401)
    expect(error.message).toBe('Incorrect email or password')
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('turns other error statuses into ApiError without touching the token', async () => {
    setToken('valid-token')
    const call = getMe(fakeFetch(jsonResponse(404, { detail: 'Application not found' })))

    const error = await expectApiError(call)

    expect(error.status).toBe(404)
    expect(error.message).toBe('Application not found')
    expect(getToken()).toBe('valid-token')
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('handles a non-JSON error body, e.g. an HTML page from a proxy', async () => {
    const htmlPage = new Response('<html>Bad Gateway</html>', { status: 502 })

    const error = await expectApiError(getMe(fakeFetch(htmlPage)))

    expect(error.status).toBe(502)
    expect(error.message).toBe(SERVER_ERROR_MESSAGE)
  })

  it('turns a network failure into ApiError with status 0', async () => {
    const call = getMe(fakeFetch(new TypeError('Failed to fetch')))

    const error = await expectApiError(call)

    expect(error.status).toBe(0)
    expect(error.message).toBe(NETWORK_ERROR_MESSAGE)
  })

  it('passes a cancelled request through unchanged', async () => {
    const abort = new DOMException('The operation was aborted.', 'AbortError')

    await expect(getMe(fakeFetch(abort))).rejects.toBe(abort)
  })
})
