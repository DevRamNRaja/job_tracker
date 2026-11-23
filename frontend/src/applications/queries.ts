import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { toApiQuery, type ListState } from './listState'

type ApplicationCreate = components['schemas']['ApplicationCreate']
type ApplicationUpdate = components['schemas']['ApplicationUpdate']

/** Every applications query starts with this key, so changes can refresh them all at once. */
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

export function useApplicationDetail(jobId: string) {
  return useQuery({
    queryKey: [...APPLICATIONS_KEY, 'detail', jobId],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/api/v1/applications/{job_id}', {
          params: { path: { job_id: jobId } },
          signal,
        }),
      ),
  })
}

export function useDeleteApplication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (jobId: string) => {
      const result = await api.DELETE('/api/v1/applications/{job_id}', {
        params: { path: { job_id: jobId } },
      })
      // Already gone (e.g. deleted in another tab): the end result is the same, so no error.
      if (result.response.status === 404) return
      unwrap(result)
    },
    onSuccess: () =>
      // Mark every applications query as outdated without refetching now: the detail page is
      // still on screen and would refetch a deleted record. The list reloads when it opens.
      queryClient.invalidateQueries({ queryKey: APPLICATIONS_KEY, refetchType: 'none' }),
  })
}

export function useCreateApplication() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: ApplicationCreate) =>
      unwrap(await api.POST('/api/v1/applications', { body })),
    // A new row: every list view may change (counts, order, filters).
    onSuccess: () => queryClient.invalidateQueries({ queryKey: APPLICATIONS_KEY }),
  })
}

export function useUpdateApplication(jobId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: ApplicationUpdate) =>
      unwrap(
        await api.PATCH('/api/v1/applications/{job_id}', {
          params: { path: { job_id: jobId } },
          body,
        }),
      ),
    // The detail page and every list showing this row need the new values.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: APPLICATIONS_KEY }),
  })
}
