// The applications list, run through the whole app against a fake backend.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setToken } from '../api/token'
import type { components } from '../api/schema'
import { USER, fakeBackend, json, loginHeading, renderApp, startPageHeading } from '../test/fakeApp'

type ApplicationSummary = components['schemas']['ApplicationSummary']

function application(overrides: Partial<ApplicationSummary> = {}): ApplicationSummary {
  return {
    job_id: crypto.randomUUID(),
    cv_id: null,
    company: 'SAP',
    job_title: 'ABAP Developer',
    job_url: null,
    location: 'Walldorf',
    status: 'APPLIED',
    applied_date: '2026-11-04',
    follow_up_date: null,
    created_on: '2026-11-01T09:00:00Z',
    last_updated_on: '2026-11-04T09:00:00Z',
    ...overrides,
  }
}

/** Fake list endpoint that records every query it receives. */
function listEndpoint(
  respond: (query: URLSearchParams) => { items: ApplicationSummary[]; total: number },
) {
  const queries: URLSearchParams[] = []
  const handler = (request: Request) => {
    const query = new URL(request.url).searchParams
    queries.push(query)
    return json(200, respond(query))
  }
  return { handler, queries, lastQuery: () => Object.fromEntries(queries.at(-1) ?? []) }
}

const rows = () => screen.getAllByRole('row').slice(1) // without the header row

describe('applications list', () => {
  beforeEach(() => {
    localStorage.clear()
    setToken('stored-token')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows the applications with formatted dates and the total', async () => {
    const list = listEndpoint(() => ({
      items: [
        application({
          company: 'SAP',
          status: 'INTERVIEW',
          follow_up_date: '2026-11-10',
          last_updated_on: '2026-11-06T09:00:00Z',
        }),
        application({ company: 'BearingPoint', location: null, applied_date: null }),
      ],
      total: 2,
    }))
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })

    renderApp('/')

    expect(await screen.findByText('BearingPoint')).toBeInTheDocument()
    const [first, second] = rows()
    expect(within(first).getByText('Interview')).toBeInTheDocument()
    expect(within(first).getByText('4 Nov 2026')).toBeInTheDocument()
    expect(within(first).getByText('10 Nov 2026')).toBeInTheDocument()
    expect(within(first).getByText('6 Nov 2026')).toBeInTheDocument() // updated
    expect(within(second).getAllByText('—')).toHaveLength(3) // location, applied, follow-up
    expect(screen.getByText('Showing 1–2 of 2')).toBeInTheDocument()
    expect(list.lastQuery()).toEqual({
      sort: 'created_on',
      order: 'desc',
      limit: '20',
      offset: '0',
    })
  })

  it('filters by status, starts at page 1 again and sends the filter', async () => {
    const list = listEndpoint(() => ({ items: [application()], total: 1 }))
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })
    const user = userEvent.setup()
    renderApp('/?page=3')
    await startPageHeading()

    await user.selectOptions(screen.getByLabelText('Filter by status'), 'OFFER')

    await vi.waitFor(() => expect(list.lastQuery()).toMatchObject({ status: 'OFFER', offset: '0' }))
  })

  it('searches on submit with the trimmed text', async () => {
    const list = listEndpoint(() => ({ items: [application()], total: 1 }))
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })
    const user = userEvent.setup()
    renderApp('/')
    await screen.findByText('SAP')
    const requestsBefore = list.queries.length

    await user.type(screen.getByRole('searchbox'), '  sap  ')
    expect(list.queries).toHaveLength(requestsBefore) // typing alone sends nothing

    await user.click(screen.getByRole('button', { name: 'Search' }))

    await vi.waitFor(() => expect(list.lastQuery()).toMatchObject({ search: 'sap' }))
  })

  it('sorts with the chosen option', async () => {
    const list = listEndpoint(() => ({ items: [application()], total: 1 }))
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })
    const user = userEvent.setup()
    renderApp('/')
    await screen.findByText('SAP')

    await user.selectOptions(screen.getByLabelText('Sort by'), 'Follow-up date')

    await vi.waitFor(() =>
      expect(list.lastQuery()).toMatchObject({ sort: 'follow_up_date', order: 'asc' }),
    )
  })

  it('pages through the results', async () => {
    const list = listEndpoint((query) => {
      const offset = Number(query.get('offset'))
      const count = Math.min(20, 45 - offset)
      return {
        items: Array.from({ length: count }, (_, i) =>
          application({ company: `Company ${offset + i + 1}` }),
        ),
        total: 45,
      }
    })
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByText('Showing 1–20 of 45')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Showing 21–40 of 45')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Showing 41–45 of 45')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    expect(list.lastQuery()).toMatchObject({ offset: '40' })
  })

  it('opens the view described by the URL and ignores broken values', async () => {
    const list = listEndpoint(() => ({ items: [application()], total: 30 }))
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })

    renderApp('/?status=OFFER&q=sap&sort=nope&page=2')

    await screen.findByText('SAP')
    expect(screen.getByLabelText('Filter by status')).toHaveValue('OFFER')
    expect(screen.getByRole('searchbox')).toHaveValue('sap')
    expect(screen.getByLabelText('Sort by')).toHaveValue('newest')
    expect(list.lastQuery()).toMatchObject({ status: 'OFFER', search: 'sap', offset: '20' })
  })

  it('says so when there are no applications yet', async () => {
    fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })

    renderApp('/')

    expect(await screen.findByText('No applications yet.')).toBeInTheDocument()
  })

  it('offers to clear filters when nothing matches', async () => {
    const list = listEndpoint((query) =>
      query.has('status') ? { items: [], total: 0 } : { items: [application()], total: 1 },
    )
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })
    const user = userEvent.setup()
    renderApp('/?status=OFFER')

    await user.click(await screen.findByRole('button', { name: 'Clear filters' }))

    expect(await screen.findByText('SAP')).toBeInTheDocument()
    expect(screen.getByLabelText('Filter by status')).toHaveValue('')
  })

  it('handles a page beyond the end, e.g. from an old link', async () => {
    const list = listEndpoint((query) =>
      query.get('offset') === '0' ? { items: [application()], total: 1 } : { items: [], total: 1 },
    )
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
    })
    const user = userEvent.setup()
    renderApp('/?page=5')

    await user.click(await screen.findByRole('button', { name: 'Go to the first page' }))

    expect(await screen.findByText('SAP')).toBeInTheDocument()
  })

  it('shows an error with a retry', async () => {
    let calls = 0
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': () => {
        calls += 1
        return calls === 1
          ? json(500, { detail: 'Internal Server Error' })
          : json(200, { items: [application()], total: 1 })
      },
    })
    const user = userEvent.setup()
    renderApp('/')

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your applications.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('SAP')).toBeInTheDocument()
  })

  it('links only safe job URLs, opening them in a new tab', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': () =>
        json(200, {
          items: [
            application({ job_title: 'Safe job', job_url: 'https://jobs.sap.com/1' }),
            application({ job_title: 'Bad job', job_url: 'javascript:alert(1)' }),
          ],
          total: 2,
        }),
    })

    renderApp('/')

    const link = await screen.findByRole('link', { name: /Safe job/ })
    expect(link).toHaveAttribute('href', 'https://jobs.sap.com/1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByText('Bad job').closest('a')).toBeNull()
  })

  it('returns to the requested view, filters included, after logging in', async () => {
    localStorage.clear() // logged out
    const list = listEndpoint(() => ({ items: [application()], total: 1 }))
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': list.handler,
      'POST /api/v1/auth/login': () =>
        json(200, { access_token: 'new-token', token_type: 'bearer', expires_in: 3600 }),
    })
    const user = userEvent.setup()
    renderApp('/?status=INTERVIEW')

    await loginHeading()
    await user.type(screen.getByLabelText('Email'), 'ram@mail.com')
    await user.type(screen.getByLabelText('Password'), 'Secret-Password-1')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    await startPageHeading()
    expect(screen.getByLabelText('Filter by status')).toHaveValue('INTERVIEW')
    await vi.waitFor(() => expect(list.lastQuery()).toMatchObject({ status: 'INTERVIEW' }))
  })
})
