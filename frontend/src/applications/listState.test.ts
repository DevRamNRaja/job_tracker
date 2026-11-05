import { describe, expect, it } from 'vitest'

import {
  listPathFrom,
  readListState,
  toApiQuery,
  writeListState,
  type ListState,
} from './listState'

const DEFAULTS: ListState = { status: null, search: '', sort: 'newest', page: 1 }

describe('readListState', () => {
  it('uses the defaults for an empty URL', () => {
    expect(readListState(new URLSearchParams())).toEqual(DEFAULTS)
  })

  it('reads every value', () => {
    const params = new URLSearchParams('status=OFFER&q=%20sap%20&sort=followUp&page=3')
    expect(readListState(params)).toEqual({
      status: 'OFFER',
      search: 'sap',
      sort: 'followUp',
      page: 3,
    })
  })

  it('falls back to defaults for broken values instead of failing', () => {
    const params = new URLSearchParams('status=nope&sort=toString&page=-2')
    expect(readListState(params)).toEqual(DEFAULTS)
    expect(readListState(new URLSearchParams('page=1.5')).page).toBe(1)
    expect(readListState(new URLSearchParams('page=abc')).page).toBe(1)
  })

  it('cuts the search to the backend limit', () => {
    const params = new URLSearchParams({ q: 'x'.repeat(250) })
    expect(readListState(params).search).toHaveLength(200)
  })
})

describe('writeListState', () => {
  it('keeps the URL empty for the defaults', () => {
    expect(writeListState(DEFAULTS).toString()).toBe('')
  })

  it('round-trips through the URL', () => {
    const state: ListState = { status: 'APPLIED', search: 'sap', sort: 'updated', page: 2 }
    expect(readListState(writeListState(state))).toEqual(state)
  })
})

describe('toApiQuery', () => {
  it('maps the default view to the API defaults', () => {
    expect(toApiQuery(DEFAULTS)).toEqual({
      status: undefined,
      search: undefined,
      sort: 'created_on',
      order: 'desc',
      limit: 20,
      offset: 0,
    })
  })

  it('turns the 1-based page into an offset and the sort key into sort + order', () => {
    const query = toApiQuery({ status: 'OFFER', search: 'sap', sort: 'followUp', page: 3 })
    expect(query).toMatchObject({
      status: 'OFFER',
      search: 'sap',
      sort: 'follow_up_date',
      order: 'asc',
      offset: 40,
    })
  })
})

describe('listPathFrom', () => {
  it('returns to the list with the filters the user came from', () => {
    expect(listPathFrom({ listSearch: '?status=APPLIED&page=2' })).toBe('/?status=APPLIED&page=2')
  })

  it('returns to the plain list without usable state', () => {
    expect(listPathFrom(null)).toBe('/')
    expect(listPathFrom({ listSearch: '' })).toBe('/')
    expect(listPathFrom({ listSearch: '//evil.example' })).toBe('/')
  })
})
