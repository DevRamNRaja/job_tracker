import { useAuth } from '../auth/AuthContext'

// Placeholder until the applications list arrives in PR 4.
export function HomePage() {
  const { state } = useAuth()
  if (state.status !== 'authenticated') {
    return null // cannot happen inside ProtectedRoute; keeps TypeScript precise
  }

  return (
    <>
      <h1 className="h3">Welcome, {state.user.user_name}</h1>
      <p className="text-body-secondary">Your job applications will appear here.</p>
    </>
  )
}
