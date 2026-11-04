import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'

import { ApiError, UNKNOWN_ERROR_MESSAGE } from '../api/errors'
import { useAuth } from '../auth/AuthContext'

interface FormError {
  message: string
  details: string[]
}

// PR 3b replaces this simple form with React Hook Form + Zod and adds the register page.
export function LoginPage() {
  const { state, login } = useAuth()
  const [error, setError] = useState<FormError | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Logged in, or checking a stored token: the protected pages handle loading and errors.
  if (state.status !== 'anonymous') {
    return <Navigate to="/" replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setError(null)
    setSubmitting(true)
    try {
      await login(String(form.get('email')), String(form.get('password')))
      // Success: the auth state changes and the redirect above takes over.
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? { message: caught.message, details: caught.fieldErrors.map((f) => f.message) }
          : { message: UNKNOWN_ERROR_MESSAGE, details: [] },
      )
      setSubmitting(false)
    }
  }

  return (
    <div className="row justify-content-center">
      <div className="col-sm-10 col-md-6 col-lg-4">
        <h1 className="h3 mb-4">Log in</h1>

        {state.sessionExpired && (
          <div className="alert alert-info" role="status">
            Your session has ended. Please log in again.
          </div>
        )}

        {error && (
          <div className="alert alert-danger" role="alert">
            {error.message}
            {error.details.length > 0 && (
              <ul className="mb-0 mt-2">
                {error.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label htmlFor="email" className="form-label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              className="form-control"
              autoComplete="email"
              required
            />
          </div>
          <div className="mb-4">
            <label htmlFor="password" className="form-label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="form-control"
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary w-100" disabled={submitting}>
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      </div>
    </div>
  )
}
