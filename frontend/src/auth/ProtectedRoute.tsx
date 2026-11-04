import { Navigate, Outlet } from 'react-router'

import { LoadingSpinner } from '../components/LoadingSpinner'
import { useAuth } from './AuthContext'

/** Wraps every page that needs a logged-in user. */
export function ProtectedRoute() {
  const { state } = useAuth()

  switch (state.status) {
    case 'loading':
      return <LoadingSpinner />
    case 'error':
      return (
        <div className="alert alert-warning" role="alert">
          <p>Could not load your account. {state.message}</p>
          <button type="button" className="btn btn-outline-dark btn-sm" onClick={state.retry}>
            Try again
          </button>
        </div>
      )
    case 'anonymous':
      return <Navigate to="/login" replace />
    case 'authenticated':
      return <Outlet />
  }
}
