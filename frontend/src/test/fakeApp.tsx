// Test helpers: the whole app (routes, auth state, API client) against a fake backend.
// Only fetch is replaced; everything above it is the real code.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'

import App from '../App'
import { AuthProvider } from '../auth/AuthProvider'

export const USER = {
  user_id: '6f1c2a3e-0000-4000-8000-000000000001',
  email: 'ram@mail.com',
  user_name: 'Ram',
  created_on: '2026-11-03T10:00:00Z',
}

export type Handler = (request: Request) => Response | Promise<Response>

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Answers the start page's list request unless a test sets its own. */
const DEFAULT_ROUTES: Record<string, Handler> = {
  'GET /api/v1/applications': () => json(200, { items: [], total: 0 }),
}

/** Replaces fetch. Routes are keyed like "GET /api/v1/auth/me". */
export function fakeBackend(routes: Record<string, Handler>) {
  const allRoutes = { ...DEFAULT_ROUTES, ...routes }
  const fetchMock = vi.fn(async (request: Request) => {
    const key = `${request.method} ${new URL(request.url).pathname}`
    const handler = allRoutes[key]
    // An unknown request shows up on screen and in the failing test's output.
    return handler ? handler(request) : json(599, { detail: `Unexpected request: ${key}` })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function renderApp(path = '/') {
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

export const loginHeading = () => screen.findByRole('heading', { name: 'Log in' })
export const startPageHeading = () => screen.findByRole('heading', { name: 'Applications' })
