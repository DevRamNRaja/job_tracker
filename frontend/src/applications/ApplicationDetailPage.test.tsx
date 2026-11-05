// The detail page and deleting, run through the whole app against a fake backend.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { components } from '../api/schema'
import { setToken } from '../api/token'
import { USER, fakeBackend, json, renderApp, startPageHeading } from '../test/fakeApp'

type ApplicationDetail = components['schemas']['ApplicationDetail']

const JOB_ID = '3f2a6c1e-8b4d-4e2f-9a7c-1d5e6f7a8b9c'
const DETAIL_PATH = `/api/v1/applications/${JOB_ID}`

const DETAIL: ApplicationDetail = {
  job_id: JOB_ID,
  cv_id: null,
  company: 'SAP',
  job_title: 'ABAP Developer',
  job_url: 'https://jobs.sap.com/123',
  location: 'Walldorf',
  status: 'INTERVIEW',
  applied_date: '2026-10-20',
  follow_up_date: '2026-11-10',
  created_on: '2026-10-18T09:00:00Z',
  last_updated_on: '2026-11-04T09:00:00Z',
  description: 'Build RAP services.\nWork with CDS views.',
  notes: '<b>Ask about remote days</b>',
  // Deliberately out of order: the page sorts by time.
  history: [
    { old_status: 'APPLIED', new_status: 'INTERVIEW', changed_on: '2026-10-30T10:00:00Z' },
    { old_status: null, new_status: 'SAVED', changed_on: '2026-10-18T09:00:00Z' },
    { old_status: 'SAVED', new_status: 'APPLIED', changed_on: '2026-10-20T08:00:00Z' },
  ],
}

const SUMMARY = {
  job_id: JOB_ID,
  cv_id: null,
  company: 'SAP',
  job_title: 'ABAP Developer',
  job_url: null,
  location: 'Walldorf',
  status: 'INTERVIEW',
  applied_date: '2026-10-20',
  follow_up_date: null,
  created_on: '2026-10-18T09:00:00Z',
  last_updated_on: '2026-11-04T09:00:00Z',
}

const detailHeading = () => screen.findByRole('heading', { name: 'SAP' })

/** The value shown next to a label in the facts list, e.g. fact('Applied'). */
const fact = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling

describe('application detail', () => {
  beforeEach(() => {
    localStorage.clear()
    setToken('stored-token')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens from the list and shows every field and the history in order', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': () => json(200, { items: [SUMMARY], total: 1 }),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('link', { name: 'SAP' }))

    expect(await detailHeading()).toBeInTheDocument()
    expect(screen.getByText('Interview')).toBeInTheDocument()
    expect(fact('Location')).toHaveTextContent('Walldorf')
    expect(screen.getByRole('link', { name: /jobs\.sap\.com\/123/ })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    )
    expect(fact('Applied')).toHaveTextContent('20 Oct 2026')
    expect(fact('Follow-up')).toHaveTextContent('10 Nov 2026')
    // Line breaks kept as text:
    expect(screen.getByText(/Build RAP services\.\s+Work with CDS views\./)).toBeInTheDocument()

    const history = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(history.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Added as Saved'),
      expect.stringContaining('Saved → Applied'),
      expect.stringContaining('Applied → Interview'),
    ])
  })

  it('shows user text as text, never as HTML', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
    })

    renderApp(`/applications/${JOB_ID}`)

    expect(await screen.findByText('<b>Ask about remote days</b>')).toBeInTheDocument()
    expect(document.querySelector('b')).toBeNull()
  })

  it('goes back to the list with the filters the user came from', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': () => json(200, { items: [SUMMARY], total: 1 }),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
    })
    const user = userEvent.setup()
    renderApp('/?status=INTERVIEW')

    await user.click(await screen.findByRole('link', { name: 'SAP' }))
    await user.click(await screen.findByRole('link', { name: '← All applications' }))

    await startPageHeading()
    expect(screen.getByLabelText('Filter by status')).toHaveValue('INTERVIEW')
  })

  it('goes back to the plain list when opened directly', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
    })

    renderApp(`/applications/${JOB_ID}`)

    expect(await screen.findByRole('link', { name: '← All applications' })).toHaveAttribute(
      'href',
      '/',
    )
  })

  it('says "not found" for a missing application', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(404, { detail: 'Application not found' }),
    })

    renderApp(`/applications/${JOB_ID}`)

    expect(
      await screen.findByRole('heading', { name: 'Application not found' }),
    ).toBeInTheDocument()
  })

  it('says "not found" for a broken id, without asking the server', async () => {
    const fetchMock = fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })

    renderApp('/applications/not-a-uuid')

    expect(
      await screen.findByRole('heading', { name: 'Application not found' }),
    ).toBeInTheDocument()
    const paths = fetchMock.mock.calls.map(([request]) => new URL(request.url).pathname)
    expect(paths).toEqual(['/api/v1/auth/me'])
  })

  it('shows an error with a retry when loading fails', async () => {
    let calls = 0
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => {
        calls += 1
        return calls === 1 ? json(500, { detail: 'Internal Server Error' }) : json(200, DETAIL)
      },
    })
    const user = userEvent.setup()
    renderApp(`/applications/${JOB_ID}`)

    await user.click(await screen.findByRole('button', { name: 'Try again' }))

    expect(await detailHeading()).toBeInTheDocument()
  })
})

describe('deleting an application', () => {
  beforeEach(() => {
    localStorage.clear()
    setToken('stored-token')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('deletes after confirmation and returns to a refreshed list', async () => {
    let deleted = false
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'GET /api/v1/applications': () =>
        json(200, deleted ? { items: [], total: 0 } : { items: [SUMMARY], total: 1 }),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
      [`DELETE ${DETAIL_PATH}`]: () => {
        deleted = true
        return new Response(null, { status: 204 })
      },
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('link', { name: 'SAP' }))
    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent('This cannot be undone.')
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByText('No applications yet.')).toBeInTheDocument()
    expect(deleted).toBe(true)
  })

  it('does nothing when cancelled', async () => {
    const fetchMock = fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
    })
    const user = userEvent.setup()
    renderApp(`/applications/${JOB_ID}`)

    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([request]) => request.method === 'DELETE')).toBe(false)
  })

  it('shows the error and stays on the page when deleting fails', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
      [`DELETE ${DETAIL_PATH}`]: () => json(500, { detail: 'Internal Server Error' }),
    })
    const user = userEvent.setup()
    renderApp(`/applications/${JOB_ID}`)

    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete this application.')
    expect(screen.getByRole('heading', { name: 'SAP' })).toBeInTheDocument()
  })

  it('treats "already deleted" (404) as done', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(200, DETAIL),
      [`DELETE ${DETAIL_PATH}`]: () => json(404, { detail: 'Application not found' }),
    })
    const user = userEvent.setup()
    renderApp(`/applications/${JOB_ID}`)

    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByText('No applications yet.')).toBeInTheDocument()
  })
})
