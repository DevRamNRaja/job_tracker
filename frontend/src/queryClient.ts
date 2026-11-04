import { QueryClient } from '@tanstack/react-query'

import { ApiError } from './api/errors'

const MAX_RETRIES = 2

/**
 * A 4xx answer (not found, forbidden, invalid input) will not change on a retry.
 * Network failures (status 0) and server errors (5xx) might, so they get two more tries.
 */
export function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false
  }
  return failureCount < MAX_RETRIES
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry },
    },
  })
}
