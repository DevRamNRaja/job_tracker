// Adding and editing applications, run through the whole app against a fake backend.

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { components } from '../api/schema'
import { setToken } from '../api/token'
import { USER, fakeBackend, json, renderApp, startPageHeading } from '../test/fakeApp'

type ApplicationDetail = components['schemas']['ApplicationDetail']

const JOB_ID = '3f2a6c1e-8b4d-4e2f-9a7c-1d5e6f7a8b9c'
const DETAIL_PATH = `/api/v1/applications/${JOB_ID}`

function detail(overrides: Partial<ApplicationDetail> = {}): ApplicationDetail {
  return {
    job_id: JOB_ID,
    cv_id: null,
    company: 'SAP',
    job_title: 'ABAP Developer',
    job_url: 'https://jobs.sap.com/1',
    location: 'Walldorf',
    status: 'SAVED',
    applied_date: null,
    follow_up_date: null,
    created_on: '2026-11-01T09:00:00Z',
    last_updated_on: '2026-11-01T09:00:00Z',
    description: null,
    notes: 'Old note',
    history: [{ old_status: null, new_status: 'SAVED', changed_on: '2026-11-01T09:00:00Z' }],
    ...overrides,
  }
}

const formHeading = (name: string) => screen.findByRole('heading', { name })

describe('adding an application', () => {
  beforeEach(() => {
    localStorage.clear()
    setToken('stored-token')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('creates it from the list and opens its detail page', async () => {
    let createBody: unknown
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'POST /api/v1/applications': async (request) => {
        createBody = await request.json()
        return json(201, { ...detail(), history: undefined })
      },
      [`GET ${DETAIL_PATH}`]: () => json(200, detail()),
    })
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('link', { name: 'Add application' }))
    await formHeading('Add application')
    expect(screen.queryByLabelText('Applied on')).not.toBeInTheDocument() // new = SAVED
    await user.type(screen.getByLabelText('Company'), '  SAP  ')
    await user.type(screen.getByLabelText('Job title'), 'ABAP Developer')
    await user.type(screen.getByLabelText('Location (optional)'), 'Walldorf')
    await user.type(
      screen.getByLabelText('Link to the job posting (optional)'),
      'https://jobs.sap.com/1',
    )
    await user.click(screen.getByRole('button', { name: 'Add application' }))

    expect(await screen.findByRole('heading', { name: 'SAP' })).toBeInTheDocument()
    expect(createBody).toEqual({
      company: 'SAP',
      job_title: 'ABAP Developer',
      location: 'Walldorf',
      job_url: 'https://jobs.sap.com/1',
    })
  })

  it('checks required fields and the link in the browser, without a request', async () => {
    const fetchMock = fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })
    const user = userEvent.setup()
    renderApp('/applications/new')

    await formHeading('Add application')
    await user.type(
      screen.getByLabelText('Link to the job posting (optional)'),
      'javascript:alert(1)',
    )
    await user.click(screen.getByRole('button', { name: 'Add application' }))

    expect(await screen.findByText('Enter the company')).toBeInTheDocument()
    expect(screen.getByText('Enter the job title')).toBeInTheDocument()
    expect(
      screen.getByText('Enter a link that starts with http:// or https://'),
    ).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([request]) => request.method === 'POST')).toBe(false)
  })

  it('shows a server field error under its input', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      'POST /api/v1/applications': () =>
        json(422, {
          detail: [
            {
              loc: ['body', 'job_url'],
              msg: 'Value error, URL must start with http:// or https://',
              type: 'value_error',
            },
          ],
        }),
    })
    const user = userEvent.setup()
    renderApp('/applications/new')

    await user.type(await screen.findByLabelText('Company'), 'SAP')
    await user.type(screen.getByLabelText('Job title'), 'Dev')
    await user.type(
      screen.getByLabelText('Link to the job posting (optional)'),
      'https://x.example',
    )
    await user.click(screen.getByRole('button', { name: 'Add application' }))

    expect(await screen.findByText('URL must start with http:// or https://')).toBeInTheDocument()
    expect(screen.getByLabelText('Link to the job posting (optional)')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it('counts description characters live', async () => {
    fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })
    const user = userEvent.setup()
    renderApp('/applications/new')

    expect(await screen.findByText('0 / 50,000')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Job description (optional)'), 'RAP 😀')

    expect(screen.getByText('5 / 50,000')).toBeInTheDocument() // emoji counts as 1
  })

  it('returns to the filtered list on cancel', async () => {
    fakeBackend({ 'GET /api/v1/auth/me': () => json(200, USER) })
    const user = userEvent.setup()
    renderApp('/?status=OFFER')

    await user.click(await screen.findByRole('link', { name: 'Add application' }))
    await user.click(await screen.findByRole('link', { name: 'Cancel' }))

    await startPageHeading()
    expect(screen.getByLabelText('Filter by status')).toHaveValue('OFFER')
  })
})

describe('editing an application', () => {
  beforeEach(() => {
    localStorage.clear()
    setToken('stored-token')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('opens prefilled, sends the changes and shows the updated detail page', async () => {
    let stored = detail()
    let updateBody: unknown
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(200, stored),
      [`PATCH ${DETAIL_PATH}`]: async (request) => {
        updateBody = await request.json()
        stored = { ...stored, location: null, notes: 'New note' }
        return json(200, { ...stored, history: undefined })
      },
    })
    const user = userEvent.setup()
    renderApp(`/applications/${JOB_ID}`)

    await user.click(await screen.findByRole('link', { name: 'Edit' }))
    await formHeading('Edit application')
    expect(screen.getByLabelText('Company')).toHaveValue('SAP')
    expect(screen.getByLabelText('Notes (optional)')).toHaveValue('Old note')

    await user.clear(screen.getByLabelText('Location (optional)'))
    await user.clear(screen.getByLabelText('Notes (optional)'))
    await user.type(screen.getByLabelText('Notes (optional)'), 'New note')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    // The moment the detail page appears, it already shows the saved values: no flash of the
    // old ones. This only holds because saving refreshes the cache before navigating.
    await screen.findByRole('heading', { name: 'SAP' })
    expect(screen.queryByText('Old note')).not.toBeInTheDocument()
    expect(screen.getByText('New note')).toBeInTheDocument()
    expect(updateBody).toEqual({
      company: 'SAP',
      job_title: 'ABAP Developer',
      location: null, // emptied = cleared
      job_url: 'https://jobs.sap.com/1',
      description: null,
      notes: 'New note',
      follow_up_date: null,
    })
  })

  it('offers the applied date only after the status left SAVED', async () => {
    let updateBody: unknown
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () =>
        json(200, detail({ status: 'APPLIED', applied_date: '2026-10-20' })),
      [`PATCH ${DETAIL_PATH}`]: async (request) => {
        updateBody = await request.json()
        return json(200, { ...detail({ status: 'APPLIED' }), history: undefined })
      },
    })
    const user = userEvent.setup()
    renderApp(`/applications/${JOB_ID}/edit`)

    const appliedOn = await screen.findByLabelText('Applied on')
    expect(appliedOn).toHaveValue('2026-10-20')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await vi.waitFor(() => expect(updateBody).toMatchObject({ applied_date: '2026-10-20' }))
  })

  it('says "not found" for a missing application', async () => {
    fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(404, { detail: 'Application not found' }),
    })

    renderApp(`/applications/${JOB_ID}/edit`)

    expect(await formHeading('Application not found')).toBeInTheDocument()
  })

  it('goes back to the detail page on cancel, without saving', async () => {
    const fetchMock = fakeBackend({
      'GET /api/v1/auth/me': () => json(200, USER),
      [`GET ${DETAIL_PATH}`]: () => json(200, detail()),
    })
    const user = userEvent.setup()
    renderApp(`/applications/${JOB_ID}/edit`)

    await user.click(await screen.findByRole('link', { name: 'Cancel' }))

    expect(await screen.findByRole('heading', { name: 'SAP' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([request]) => request.method === 'PATCH')).toBe(false)
  })
})
