// The list's filters, search, sort and page live in the URL, so the back button,
// a reload and a shared link all show the same view.

import type { components, paths } from '../api/schema'

export type ApplicationStatus = components['schemas']['ApplicationStatus']
export type ListQuery = NonNullable<paths['/api/v1/applications']['get']['parameters']['query']>

export const PAGE_SIZE = 20
export const SEARCH_MAX_LENGTH = 200 // same limit as the backend's search parameter

export const STATUSES: readonly ApplicationStatus[] = [
  'SAVED',
  'APPLIED',
  'INTERVIEW',
  'OFFER',
  'REJECTED',
  'WITHDRAWN',
]

export const SORT_OPTIONS = {
  newest: { label: 'Newest first', sort: 'created_on', order: 'desc' },
  oldest: { label: 'Oldest first', sort: 'created_on', order: 'asc' },
  updated: { label: 'Recently updated', sort: 'last_updated_on', order: 'desc' },
  followUp: { label: 'Follow-up date', sort: 'follow_up_date', order: 'asc' },
} as const satisfies Record<
  string,
  { label: string; sort: NonNullable<ListQuery['sort']>; order: NonNullable<ListQuery['order']> }
>

export type SortKey = keyof typeof SORT_OPTIONS
export const DEFAULT_SORT: SortKey = 'newest'

export interface ListState {
  status: ApplicationStatus | null
  search: string
  sort: SortKey
  page: number // 1-based, as shown to the user
}

export function isStatus(value: unknown): value is ApplicationStatus {
  return STATUSES.includes(value as ApplicationStatus)
}

export function isSortKey(value: unknown): value is SortKey {
  return typeof value === 'string' && Object.hasOwn(SORT_OPTIONS, value)
}

/** Reads the URL. Anything unknown or broken (typed by hand, old links) falls back to the default. */
export function readListState(params: URLSearchParams): ListState {
  const status = params.get('status')
  const sort = params.get('sort')
  const page = Number(params.get('page'))
  return {
    status: isStatus(status) ? status : null,
    search: (params.get('q') ?? '').trim().slice(0, SEARCH_MAX_LENGTH),
    sort: isSortKey(sort) ? sort : DEFAULT_SORT,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

/** Writes only what differs from the defaults, so the plain list stays at a clean "/". */
export function writeListState(state: ListState): URLSearchParams {
  const params = new URLSearchParams()
  if (state.status) params.set('status', state.status)
  if (state.search) params.set('q', state.search)
  if (state.sort !== DEFAULT_SORT) params.set('sort', state.sort)
  if (state.page > 1) params.set('page', String(state.page))
  return params
}

export function toApiQuery(state: ListState): ListQuery {
  const { sort, order } = SORT_OPTIONS[state.sort]
  return {
    status: state.status ?? undefined,
    search: state.search || undefined,
    sort,
    order,
    limit: PAGE_SIZE,
    offset: (state.page - 1) * PAGE_SIZE,
  }
}

/**
 * Path back to the list, with the filters the user came from. The list passes its search
 * string in the link state; anything else (direct visit, odd values) returns to the plain list.
 */
export function listPathFrom(locationState: unknown): string {
  if (
    typeof locationState === 'object' &&
    locationState !== null &&
    'listSearch' in locationState
  ) {
    const { listSearch } = locationState
    if (typeof listSearch === 'string' && listSearch.startsWith('?')) {
      return `/${listSearch}`
    }
  }
  return '/'
}
