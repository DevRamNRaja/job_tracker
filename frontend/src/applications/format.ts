import type { ApplicationStatus } from './listState'

// One fixed locale, so dates look the same for every user and in every test.
const LOCALE = 'en-GB'

// Calendar dates ("2026-11-04") have no time and no time zone. new Date("2026-11-04") would
// mean UTC midnight, which shows as the PREVIOUS day west of UTC. Reading and printing in UTC
// keeps the day exactly as stored.
const CALENDAR_DATE = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: 'UTC' })

export const EMPTY = '—'

export function formatDate(date: string | null): string {
  if (!date) return EMPTY
  const parsed = new Date(`${date}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) ? date : CALENDAR_DATE.format(parsed)
}

/** Points in time (created_on, last_updated_on): shown in the user's own time zone. */
export function formatDateTime(isoDateTime: string, timeZone?: string): string {
  const parsed = new Date(isoDateTime)
  if (Number.isNaN(parsed.getTime())) return isoDateTime
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone }).format(parsed)
}

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  SAVED: 'Saved',
  APPLIED: 'Applied',
  INTERVIEW: 'Interview',
  OFFER: 'Offer',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
}

export const STATUS_BADGE_CLASSES: Record<ApplicationStatus, string> = {
  SAVED: 'text-bg-secondary',
  APPLIED: 'text-bg-primary',
  INTERVIEW: 'text-bg-info',
  OFFER: 'text-bg-success',
  REJECTED: 'text-bg-danger',
  WITHDRAWN: 'text-bg-dark',
}

/**
 * Returns the URL only if it is http(s). The backend checks this too, but a link is where a
 * "javascript:" URL would run, so the browser checks again before rendering one.
 */
export function safeExternalUrl(url: string | null): string | null {
  if (!url) return null
  try {
    const { protocol } = new URL(url)
    return protocol === 'http:' || protocol === 'https:' ? url : null
  } catch {
    return null
  }
}
