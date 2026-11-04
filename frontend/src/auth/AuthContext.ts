import { createContext, useContext } from 'react'

import type { components } from '../api/schema'

export type User = components['schemas']['UserOut']
export type RegisterRequest = components['schemas']['RegisterRequest']

/**
 * One value instead of several booleans, so impossible combinations
 * (e.g. "loading" and "authenticated" at once) cannot be written.
 */
export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous'; sessionExpired: boolean }
  | { status: 'authenticated'; user: User }
  | { status: 'error'; message: string; retry: () => void }

export interface AuthContextValue {
  state: AuthState
  /** Throws ApiError on failure (e.g. wrong password), so the form can show the message. */
  login: (email: string, password: string) => Promise<void>
  /** Creates the account, then logs in. Throws ApiError (e.g. 409 email already registered). */
  register: (input: RegisterRequest) => Promise<void>
  /** Never throws: the user is logged out locally even if the server is unreachable. */
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (value === null) {
    throw new Error('useAuth must be used inside <AuthProvider>')
  }
  return value
}
