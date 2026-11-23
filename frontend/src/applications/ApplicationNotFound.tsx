import { Link } from 'react-router'

/** Missing, deleted, malformed or another user's id: the backend never reveals which. */
export function ApplicationNotFound({ backTo }: { backTo: string }) {
  return (
    <>
      <h1 className="h3">Application not found</h1>
      <p>It may have been deleted.</p>
      <p>
        <Link to={backTo}>← All applications</Link>
      </p>
    </>
  )
}
