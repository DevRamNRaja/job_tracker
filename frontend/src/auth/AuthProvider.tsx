import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { api, setUnauthorizedHandler, unwrap } from '../api/client'
import { clearToken, getToken, setToken, subscribeToTokenChanges } from '../api/token'
import { AuthContext, type AuthState, type RegisterRequest } from './AuthContext'

const ME_QUERY_KEY = ['auth', 'me'] as const

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  // React state, not a direct localStorage read: changing it re-renders the app.
  const [hasToken, setHasToken] = useState(() => getToken() !== null)
  const [sessionExpired, setSessionExpired] = useState(false)

  const meQuery = useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: async () => unwrap(await api.GET('/api/v1/auth/me')),
    enabled: hasToken,
    staleTime: Infinity, // name and email do not change while logged in
    retry: false, // a failed check shows "try again" instead of waiting for retries
  })

  const endSession = useCallback(
    (expired: boolean) => {
      // Drop every cached server response: the next user must never see this user's data.
      queryClient.clear()
      setHasToken(false)
      setSessionExpired(expired)
    },
    [queryClient],
  )

  // 401 on a request that carried a token: expired, revoked, or the user no longer exists.
  useEffect(() => {
    setUnauthorizedHandler(() => endSession(true))
    return () => setUnauthorizedHandler(() => {})
  }, [endSession])

  // Login or logout in another tab.
  useEffect(
    () =>
      subscribeToTokenChanges((token) => {
        if (token === null) {
          endSession(false)
          return
        }
        // Possibly a different user: reset everything and load the new user.
        setSessionExpired(false)
        setHasToken(true)
        void queryClient.resetQueries()
      }),
    [endSession, queryClient],
  )

  const login = useCallback(
    async (email: string, password: string) => {
      const result = unwrap(await api.POST('/api/v1/auth/login', { body: { email, password } }))
      setToken(result.access_token)
      queryClient.clear() // nothing from an earlier session may survive
      setSessionExpired(false)
      setHasToken(true) // enables the /auth/me query, which loads the user
    },
    [queryClient],
  )

  const register = useCallback(
    async (input: RegisterRequest) => {
      // The backend answers with the new user, not a token, so log in right after.
      unwrap(await api.POST('/api/v1/auth/register', { body: input }))
      await login(input.email, input.password)
    },
    [login],
  )

  const logout = useCallback(async () => {
    try {
      // Revoke the token on the server, so a copied token stops working too.
      await api.POST('/api/v1/auth/logout')
    } catch {
      // Server unreachable: log out locally anyway. The token expires on its own.
    }
    clearToken()
    endSession(false)
  }, [endSession])

  let state: AuthState
  if (!hasToken) {
    state = { status: 'anonymous', sessionExpired }
  } else if (meQuery.isSuccess) {
    state = { status: 'authenticated', user: meQuery.data }
  } else if (meQuery.isError) {
    // Not a 401 (that ends the session above): network or server trouble.
    // Keep the token; the user may be offline for a moment.
    state = {
      status: 'error',
      message: meQuery.error.message,
      retry: () => void meQuery.refetch(),
    }
  } else {
    state = { status: 'loading' }
  }

  return <AuthContext value={{ state, login, register, logout }}>{children}</AuthContext>
}
