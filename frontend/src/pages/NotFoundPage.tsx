import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <>
      <h1 className="h3">Page not found</h1>
      <p>
        <Link to="/">Back to the start page</Link>
      </p>
    </>
  )
}
