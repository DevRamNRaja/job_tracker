import { useState } from 'react'
import { Link, Outlet } from 'react-router'

import { useAuth } from '../auth/AuthContext'

export function AppLayout() {
  const { state, logout } = useAuth()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    setLoggingOut(true)
    try {
      await logout() // never throws; the app then shows the login page
    } finally {
      // This layout stays mounted across logout and the next login, so reset the state.
      setLoggingOut(false)
    }
  }

  return (
    <>
      <nav className="navbar bg-body-tertiary border-bottom">
        <div className="container">
          <Link className="navbar-brand" to="/">
            Job Tracker
          </Link>
          {state.status === 'authenticated' && (
            <div className="d-flex align-items-center gap-3">
              <span className="navbar-text">{state.user.user_name}</span>
              <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                disabled={loggingOut}
                onClick={handleLogout}
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </nav>
      <main className="container py-4">
        <Outlet />
      </main>
    </>
  )
}
