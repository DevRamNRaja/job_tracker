// Runs the whole app (routes, auth state, API client) against a fake backend.
// Only fetch is replaced; everything above it is the real code.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import App from './App'
import { NETWORK_ERROR_MESSAGE } from './api/errors'
import { TOKEN_KEY, clearToken, getToken, setToken } from './api/token'
import { AuthProvider } from './auth/AuthProvider'

const USER = {
  user_id: '6f1c2a3e-0000-4000-8000-000000000001',
  email: 'ram@mail.com',
  user_name: 'Ram',
  created_on: '2026-11-03T10:00:00Z',
}

type Handler = (request: Request) => Response | Promise<Response>

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Replaces fetch. Routes are keyed like "GET /api/v1/auth/me". */
function fakeBackend(routes: Record<string, Handler>) {
  const fetchMock = vi.fn(async (request: Request) => {
    const key = `${request.method} ${new URL(request.url).pathname}`
    const handler = routes[key]
    // An unknown request shows up on screen and in the failing test's output.
    return handler ? handler(request) : json(599, { detail: `Unexpected request: ${key}` })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderApp(path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const loginHeading = () => screen.findByRole('heading', { name: 'Log in' })
const welcomeHeading = () => screen.findByRole('heading', { name: 'Welcome, Ram' })

describe('authentication', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the login page when logged out, without calling the API', async () => {
    const fetchMock = fakeBackend({})

    renderApp('/')

    expect(await loginHeading()).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the start page for a stored valid token', async () => {
    setToken('stored-token')
    fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })

    renderApp('/')

    expect(await welcomeHeading()).toBeInTheDocument()
  })

  it('logs in, stores the token and shows the start page', async () => {
    let loginBody: unknown
    fakeBackend({
      'POST /api/v1/auth/login': async (request) => {
        loginBody = await request.json()
        return json(200, { access_token: 'new-token', token_type: 'bearer', expires_in: 3600 })
      },
      'GET /api/v1/auth/me': () => json(200, USER),
    })
    const user = userEvent.setup()
    renderApp('/login')

    await user.type(await screen.findByLabelText('Email'), 'ram@mail.com')
    await user.type(screen.getByLabelText('Password'), 'Secret-Password-1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await welcomeHeading()).toBeInTheDocument()
    expect(loginBody).toEqual({ email: 'ram@mail.com', password: 'Secret-Password-1' })
    expect(getToken()).toBe('new-token')
  })

  it('shows the server message for a wrong password, not "session ended"', async () => {
    fakeBackend({
      'POST /api/v1/auth/login': () => json(401, { detail: 'Invalid email or password' }),
    })
    const user = userEvent.setup()
    renderApp('/login')

    await user.type(await screen.findByLabelText('Email'), 'ram@mail.com')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')
    expect(screen.queryByText(/session has ended/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
  })

  it('ends an expired session, clears the token and says why', async () => {
    setToken('expired-token')
    fakeBackend({ 'GET /api/v1/auth/me': () => json(401, { detail: 'Token has expired' }) })

    renderApp('/')

    expect(await loginHeading()).toBeInTheDocument()
    expect(screen.getByText('Your session has ended. Please log in again.')).toBeInTheDocument()
    expect(getToken()).toBeNull()
  })

  it('keeps the token when the server is unreachable and offers a retry', async () => {
    setToken('stored-token')
    let calls = 0
    fakeBackend({
      'GET /api/v1/auth/me': () => {
        calls += 1
        if (calls === 1) {
          throw new TypeError('Failed to fetch')
        }
        return json(200, USER)
      },
    })
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE)
    expect(getToken()).toBe('stored-token')

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await welcomeHeading()).toBeInTheDocument()
  })

  it('logs out: revokes the token on the server and returns to login', async () => {
    setToken('stored-token')
    let logoutAuthHeader: string | null = null
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'POST /api/v1/auth/logout': (request) => {
        logoutAuthHeader = request.headers.get('Authorization')
        return new Response(null, { status: 204 })
      },
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Log out' }))

    expect(await loginHeading()).toBeInTheDocument()
    expect(logoutAuthHeader).toBe('Bearer stored-token')
    expect(getToken()).toBeNull()
    expect(screen.queryByText(/session has ended/)).not.toBeInTheDocument()
  })

  it('can log out again after logging back in, without a page reload', async () => {
    setToken('stored-token')
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'POST /api/v1/auth/logout': () => new Response(null, { status: 204 }),
      'POST /api/v1/auth/login': () =>
        json(200, { access_token: 'new-token', token_type: 'bearer', expires_in: 3600 }),
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Log out' }))
    await user.type(await screen.findByLabelText('Email'), 'ram@mail.com')
    await user.type(screen.getByLabelText('Password'), 'Secret-Password-1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await welcomeHeading()

    // The layout stays mounted across logout and login, so its button state must reset.
    expect(screen.getByRole('button', { name: 'Log out' })).toBeEnabled()
  })

  it('logs out locally even when the server cannot be reached', async () => {
    setToken('stored-token')
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'POST /api/v1/auth/logout': () => {
        throw new TypeError('Failed to fetch')
      },
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Log out' }))

    expect(await loginHeading()).toBeInTheDocument()
    expect(getToken()).toBeNull()
  })

  it('follows a logout in another tab', async () => {
    setToken('stored-token')
    fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })
    renderApp('/')
    expect(await welcomeHeading()).toBeInTheDocument()

    // What the browser does when another tab logs out:
    clearToken()
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_KEY }))
    })

    expect(await loginHeading()).toBeInTheDocument()
  })

  it('sends a logged-in user from /login to the start page', async () => {
    setToken('stored-token')
    fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })

    renderApp('/login')

    expect(await welcomeHeading()).toBeInTheDocument()
  })

  it('shows a not-found page for unknown addresses', async () => {
    fakeBackend({})

    renderApp('/no-such-page')

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
