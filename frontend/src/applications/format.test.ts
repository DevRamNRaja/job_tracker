import { describe, expect, it } from 'vitest'

import { EMPTY, formatDate, formatDateTime, safeExternalUrl } from './format'

describe('formatDate (calendar dates)', () => {
  it('shows the stored day, whatever the time zone', () => {
    // Would show "3 Nov 2026" west of UTC if parsed with new Date("2026-11-04").
    expect(formatDate('2026-11-04')).toBe('4 Nov 2026')
    expect(formatDate('2026-01-01')).toBe('1 Jan 2026')
  })

  it('shows a dash for a missing date and leaves broken values readable', () => {
    expect(formatDate(null)).toBe(EMPTY)
    expect(formatDate('not-a-date')).toBe('not-a-date')
  })
})

describe('formatDateTime (points in time)', () => {
  it('uses the given time zone', () => {
    // 23:30 UTC is already the next day in Berlin.
    expect(formatDateTime('2026-11-04T23:30:00Z', 'Europe/Berlin')).toBe('5 Nov 2026')
    expect(formatDateTime('2026-11-04T23:30:00Z', 'UTC')).toBe('4 Nov 2026')
  })
})

describe('safeExternalUrl', () => {
  it('keeps http and https links', () => {
    expect(safeExternalUrl('https://jobs.sap.com/123')).toBe('https://jobs.sap.com/123')
    expect(safeExternalUrl('http://example.com')).toBe('http://example.com')
  })

  it('drops links that could run code or are not URLs', () => {
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(safeExternalUrl('JavaScript:alert(1)')).toBeNull()
    expect(safeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(safeExternalUrl('example.com')).toBeNull()
    expect(safeExternalUrl(null)).toBeNull()
  })
})
