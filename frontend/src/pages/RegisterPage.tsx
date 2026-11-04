import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, Navigate } from 'react-router'

import { ApiError } from '../api/errors'
import { useAuth } from '../auth/AuthContext'
import { registerSchema, type RegisterInput } from '../auth/validation'
import { FormField } from '../components/FormField'
import { PasswordChecklist } from '../components/PasswordChecklist'
import { applyServerErrors } from '../forms/applyServerErrors'

const EMPTY_FORM: RegisterInput = { email: '', user_name: '', password: '', confirm_password: '' }

export function RegisterPage() {
  const { state, register: createAccount } = useAuth()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(registerSchema), defaultValues: EMPTY_FORM })
  // useWatch instead of watch(): re-renders on change and works with React's compiler.
  const typedPassword = useWatch({ control, name: 'password' })

  if (state.status !== 'anonymous') {
    return <Navigate to="/" replace />
  }

  const onSubmit = handleSubmit(async ({ email, user_name, password }) => {
    setFormError(null)
    try {
      await createAccount({ email, user_name, password })
      // Success: logged in, the redirect above takes over.
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setError('email', { type: 'server', message: error.message })
        return
      }
      setFormError(applyServerErrors(error, setError, ['email', 'user_name', 'password']))
    }
  })

  return (
    <div className="row justify-content-center">
      <div className="col-sm-10 col-md-6 col-lg-4">
        <h1 className="h3 mb-4">Create account</h1>

        {formError && (
          <div className="alert alert-danger" role="alert">
            {formError}
          </div>
        )}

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
            id="user_name"
            label="Display name"
            autoComplete="name"
            registration={register('user_name')}
            error={errors.user_name?.message}
          />
          <FormField
            id="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            registration={register('password')}
            error={errors.password?.message}
          >
            <PasswordChecklist password={typedPassword} />
          </FormField>
          <FormField
            id="confirm_password"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            registration={register('confirm_password')}
            error={errors.confirm_password?.message}
          />
          <button type="submit" className="btn btn-primary w-100 mt-2" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="mt-4 text-center">
          Already registered? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  )
}
