// The create/edit form: its rules and how its values become API requests.
// The limits mirror the backend (models/job_application.py, schemas/application.py).

import { z } from 'zod'

import type { components } from '../api/schema'

type ApplicationCreate = components['schemas']['ApplicationCreate']
type ApplicationUpdate = components['schemas']['ApplicationUpdate']
type ApplicationRead = components['schemas']['ApplicationRead']

export const SHORT_TEXT_MAX_LENGTH = 200
export const JOB_URL_MAX_LENGTH = 2048
export const DESCRIPTION_MAX_LENGTH = 50_000
export const NOTES_MAX_LENGTH = 10_000

/** Counts characters like Python's len(): an emoji is 1, not 2 as with .length. */
export function characterCount(text: string): number {
  return Array.from(text).length
}

function maxCharacters(limit: number) {
  return [
    (text: string) => characterCount(text) <= limit,
    `At most ${limit.toLocaleString('en-GB')} characters`,
  ] as const
}

// Same rule as the backend's _check_url: scheme http or https, and a host after "//".
const HTTP_URL = /^https?:\/\/[^/?#]+/i
const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/

const requiredText = (missingMessage: string) =>
  z
    .string()
    .trim()
    .min(1, missingMessage)
    .refine(...maxCharacters(SHORT_TEXT_MAX_LENGTH))

const optionalDate = z.string().refine((value) => value === '' || CALENDAR_DATE.test(value), {
  message: 'Enter a valid date',
})

export const applicationFormSchema = z.object({
  company: requiredText('Enter the company'),
  job_title: requiredText('Enter the job title'),
  location: z
    .string()
    .trim()
    .refine(...maxCharacters(SHORT_TEXT_MAX_LENGTH)),
  job_url: z
    .string()
    .trim()
    .refine((url) => url === '' || HTTP_URL.test(url), {
      message: 'Enter a link that starts with http:// or https://',
    })
    .refine(...maxCharacters(JOB_URL_MAX_LENGTH)),
  // Long texts are not trimmed: line breaks and indentation are part of what the user wrote.
  description: z.string().refine(...maxCharacters(DESCRIPTION_MAX_LENGTH)),
  notes: z.string().refine(...maxCharacters(NOTES_MAX_LENGTH)),
  applied_date: optionalDate,
  follow_up_date: optionalDate,
})

export type ApplicationFormInput = z.input<typeof applicationFormSchema>
export type ApplicationFormValues = z.output<typeof applicationFormSchema>

export const EMPTY_APPLICATION_FORM: ApplicationFormInput = {
  company: '',
  job_title: '',
  location: '',
  job_url: '',
  description: '',
  notes: '',
  applied_date: '',
  follow_up_date: '',
}

/** Empty or only whitespace means "no value". */
function valueOrNull(text: string): string | null {
  return text.trim() === '' ? null : text
}

/** A new application: empty fields are left out. Its status always starts as SAVED. */
export function toCreateRequest(values: ApplicationFormValues): ApplicationCreate {
  const request: ApplicationCreate = { company: values.company, job_title: values.job_title }
  const optional = {
    location: valueOrNull(values.location),
    job_url: valueOrNull(values.job_url),
    description: valueOrNull(values.description),
    notes: valueOrNull(values.notes),
    follow_up_date: valueOrNull(values.follow_up_date),
  }
  for (const [field, value] of Object.entries(optional)) {
    if (value !== null) {
      Object.assign(request, { [field]: value })
    }
  }
  return request
}

/**
 * An edit: every field is sent, and an emptied field becomes null, which clears it.
 * applied_date is only sent when the form showed it (status past SAVED).
 */
export function toUpdateRequest(
  values: ApplicationFormValues,
  includeAppliedDate: boolean,
): ApplicationUpdate {
  return {
    company: values.company,
    job_title: values.job_title,
    location: valueOrNull(values.location),
    job_url: valueOrNull(values.job_url),
    description: valueOrNull(values.description),
    notes: valueOrNull(values.notes),
    follow_up_date: valueOrNull(values.follow_up_date),
    ...(includeAppliedDate && { applied_date: valueOrNull(values.applied_date) }),
  }
}

/** Fills the edit form from a stored application (null becomes an empty field). */
export function toFormInput(application: ApplicationRead): ApplicationFormInput {
  return {
    company: application.company,
    job_title: application.job_title,
    location: application.location ?? '',
    job_url: application.job_url ?? '',
    description: application.description ?? '',
    notes: application.notes ?? '',
    applied_date: application.applied_date ?? '',
    follow_up_date: application.follow_up_date ?? '',
  }
}

export const FORM_FIELDS = [
  'company',
  'job_title',
  'location',
  'job_url',
  'description',
  'notes',
  'applied_date',
  'follow_up_date',
] as const satisfies readonly (keyof ApplicationFormInput)[]
