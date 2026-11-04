import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api, unwrap } from '../api/client'
import { toApiQuery, type ListState } from './listState'

/** Every applications query starts with this key, so PR 4b can refresh them all at once. */
export const APPLICATIONS_KEY = ['applications'] as const

export function useApplicationList(state: ListState) {
  const query = toApiQuery(state)
  return useQuery({
    queryKey: [...APPLICATIONS_KEY, 'list', query],
    // signal: leaving the page or changing filters cancels the old request.
    queryFn: async ({ signal }) =>
      unwrap(await api.GET('/api/v1/applications', { params: { query }, signal })),
    // Keep showing the current page while the next one loads, instead of a spinner flash.
    placeholderData: keepPreviousData,
  })
}
