import { describe, expect, it } from 'vitest'

import {
  EMPTY_APPLICATION_FORM,
  applicationFormSchema,
  characterCount,
  toCreateRequest,
  toFormInput,
  toUpdateRequest,
  type ApplicationFormInput,
} from './applicationFormSchema'

const VALID: ApplicationFormInput = {
  ...EMPTY_APPLICATION_FORM,
  company: 'SAP',
  job_title: 'ABAP Developer',
}

function errorsFor(values: Partial<ApplicationFormInput>) {
  const result = applicationFormSchema.safeParse({ ...VALID, ...values })
  return result.success ? {} : result.error.flatten().fieldErrors
}

describe('applicationFormSchema', () => {
  it('needs company and job title, ignoring surrounding spaces', () => {
    expect(errorsFor({ company: '   ', job_title: '' })).toEqual({
      company: ['Enter the company'],
      job_title: ['Enter the job title'],
    })
    expect(applicationFormSchema.parse({ ...VALID, company: '  SAP  ' }).company).toBe('SAP')
  })

  it('accepts http and https links only, like the backend', () => {
    expect(errorsFor({ job_url: 'https://jobs.sap.com/1' })).toEqual({})
    expect(errorsFor({ job_url: 'HTTP://EXAMPLE.COM' })).toEqual({})
    expect(errorsFor({ job_url: '' })).toEqual({})
    for (const url of ['javascript:alert(1)', 'ftp://example.com', 'example.com', 'https://']) {
      expect(errorsFor({ job_url: url }).job_url, url).toEqual([
        'Enter a link that starts with http:// or https://',
      ])
    }
  })

  it('uses the corrected backend limits', () => {
    expect(errorsFor({ company: 'x'.repeat(200), description: 'x'.repeat(50_000) })).toEqual({})
    expect(errorsFor({ company: 'x'.repeat(201) }).company).toEqual(['At most 200 characters'])
    expect(errorsFor({ description: 'x'.repeat(50_001) }).description).toEqual([
      'At most 50,000 characters',
    ])
    expect(errorsFor({ notes: 'x'.repeat(10_001) }).notes).toEqual(['At most 10,000 characters'])
    const longUrl = 'https://example.com/' + 'a'.repeat(2048)
    expect(errorsFor({ job_url: longUrl }).job_url).toEqual(['At most 2,048 characters'])
  })

  it('counts characters like Python, so emojis do not hit the limit early', () => {
    expect(characterCount('😀😀')).toBe(2)
    expect(errorsFor({ company: '😀'.repeat(200) })).toEqual({}) // .length would be 400
  })
})

describe('toCreateRequest', () => {
  it('leaves out empty optional fields', () => {
    const values = applicationFormSchema.parse({ ...VALID, location: '  ', notes: '\n' })
    expect(toCreateRequest(values)).toEqual({ company: 'SAP', job_title: 'ABAP Developer' })
  })

  it('sends filled fields, never an applied date (new applications start as SAVED)', () => {
    const values = applicationFormSchema.parse({
      ...VALID,
      location: ' Walldorf ',
      job_url: 'https://jobs.sap.com/1',
      description: 'Line 1\n  Line 2',
      follow_up_date: '2026-11-20',
      applied_date: '2026-11-01',
    })
    expect(toCreateRequest(values)).toEqual({
      company: 'SAP',
      job_title: 'ABAP Developer',
      location: 'Walldorf',
      job_url: 'https://jobs.sap.com/1',
      description: 'Line 1\n  Line 2', // kept exactly as written
      follow_up_date: '2026-11-20',
    })
  })
})

describe('toUpdateRequest', () => {
  it('sends emptied fields as null so they are cleared', () => {
    const values = applicationFormSchema.parse({ ...VALID, location: '' })
    expect(toUpdateRequest(values, false)).toEqual({
      company: 'SAP',
      job_title: 'ABAP Developer',
      location: null,
      job_url: null,
      description: null,
      notes: null,
      follow_up_date: null,
    })
  })

  it('sends the applied date only when the form showed it', () => {
    const values = applicationFormSchema.parse({ ...VALID, applied_date: '2026-10-20' })
    expect(toUpdateRequest(values, true)).toMatchObject({ applied_date: '2026-10-20' })
    expect(toUpdateRequest(values, false)).not.toHaveProperty('applied_date')
  })
})

describe('toFormInput', () => {
  it('turns missing values into empty fields', () => {
    const input = toFormInput({
      job_id: 'x',
      cv_id: null,
      company: 'SAP',
      job_title: 'Dev',
      job_url: null,
      location: null,
      status: 'SAVED',
      applied_date: null,
      follow_up_date: '2026-11-20',
      created_on: '2026-11-01T09:00:00Z',
      last_updated_on: '2026-11-01T09:00:00Z',
      description: null,
      notes: 'Call back',
    })
    expect(input).toEqual({
      ...EMPTY_APPLICATION_FORM,
      company: 'SAP',
      job_title: 'Dev',
      follow_up_date: '2026-11-20',
      notes: 'Call back',
    })
  })
})
