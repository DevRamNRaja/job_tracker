import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation } from 'react-router'

import { useAuth } from '../auth/AuthContext'
import { getRedirectTarget } from '../auth/redirect'
import { loginSchema } from '../auth/validation'
import { FormField } from '../components/FormField'
import { applyServerErrors } from '../forms/applyServerErrors'

export function LoginPage() {
  const { state, login } = useAuth()
  const location = useLocation()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  // Logged in, or checking a stored token: the protected pages handle loading and errors.
  if (state.status !== 'anonymous') {
    return <Navigate to={getRedirectTarget(location.state)} replace />
  }

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null)
    try {
      await login(email, password)
      // Success: the auth state changes and the redirect above takes over.
    } catch (error) {
      setFormError(applyServerErrors(error, setError, ['email', 'password']))
    }
  })

  return (
    <div className="row justify-content-center">
      <div className="col-sm-10 col-md-6 col-lg-4">
        <h1 className="h3 mb-4">Log in</h1>

        {state.sessionExpired && (
          <div className="alert alert-info" role="status">
            Your session has ended. Please log in again.
          </div>
        )}
        {formError && (
          <div className="alert alert-danger" role="alert">
            {formError}
          </div>
        )}

        {/* noValidate: our own messages instead of the browser's popups */}
        <form onSubmit={onSubmit} noValidate>
          <FormField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            registration={register('email')}
            error={errors.email?.message}
          />
          <FormField
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            registration={register('password')}
            error={errors.password?.message}
          />
          <button type="submit" className="btn btn-primary w-100 mt-2" disabled={isSubmitting}>
            {isSubmitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="mt-4 text-center">
          No account yet? <Link to="/register">Create one</Link>
        </p>
      </div>
    </div>
  )
}
