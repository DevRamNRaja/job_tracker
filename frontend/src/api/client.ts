// Typed API client. Paths, parameters, request bodies and responses all come from
// schema.d.ts (generated from the backend), so a wrong URL or field fails the type check.
//
// Usage:  const user = unwrap(await api.GET('/api/v1/auth/me'))

import createClient, { type Middleware } from 'openapi-fetch'

import { ApiError, NETWORK_ERROR_MESSAGE, toApiError } from './errors'
import type { paths } from './schema'
import { clearToken, getToken } from './token'

type FetchFn = (request: Request) => Promise<Response>

let handleUnauthorized: () => void = () => {}

/**
 * Called when a request that carried a token gets 401: token expired, revoked by logout
 * in another tab, or the user was deleted. The auth layer (PR 3) sets this to "go to login".
 */
export function setUnauthorizedHandler(handler: () => void): void {
  handleUnauthorized = handler
}

const authMiddleware: Middleware = {
  onRequest({ request }) {
    const token = getToken()
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`)
    }
    return request
  },
  onResponse({ request, response }) {
    // Only a request that carried a token can mean "your session ended".
    // Login with a wrong password also returns 401, but without a token: that error must
    // reach the login form as a normal message instead of triggering a redirect.
    if (response.status === 401 && request.headers.has('Authorization')) {
      clearToken()
      handleUnauthorized()
    }
    return response
  },
}

/** fetchImpl is replaceable so tests can return fake responses without a server. */
export function createApiClient(fetchImpl: FetchFn = (request) => fetch(request)) {
  const client = createClient<paths>({
    // Same origin: the Vite proxy (dev) or the reverse proxy (production) forwards /api.
    // Written out in full because Request objects in tests need an absolute URL.
    baseUrl: window.location.origin,
    fetch: (request) => sendRequest(fetchImpl, request),
  })
  client.use(authMiddleware)
  return client
}

async function sendRequest(fetchImpl: FetchFn, request: Request): Promise<Response> {
  try {
    return await fetchImpl(request)
  } catch (error) {
    // A cancelled request (e.g. the user left the page) is not a network problem.
    // Checked by name: `instanceof DOMException` fails across realms (e.g. jsdom in tests).
    if (isAbortError(error)) {
      throw error
    }
    throw new ApiError(0, NETWORK_ERROR_MESSAGE, [], { cause: error })
  }
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  )
}

/** Returns the response data, or throws ApiError for any non-2xx response. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (!result.response.ok) {
    throw toApiError(result.response.status, result.error)
  }
  return result.data as T
}

export const api = createApiClient()
