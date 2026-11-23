import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'

import { ApiError } from '../api/errors'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ApplicationNotFound } from './ApplicationNotFound'
import { EMPTY, formatDate, formatDateTime, safeExternalUrl } from './format'
import { isJobId } from './jobId'
import { listPathFrom } from './listState'
import { useApplicationDetail, useDeleteApplication } from './queries'
import { StatusBadge } from './StatusBadge'
import { StatusHistory } from './StatusHistory'

export function ApplicationDetailPage() {
  const { jobId = '' } = useParams()
  const location = useLocation()
  const backTo = listPathFrom(location.state)

  if (!isJobId(jobId)) {
    return <ApplicationNotFound backTo={backTo} />
  }
  // key: a different id gets fresh page state (e.g. the delete confirmation closes).
  return <ApplicationDetail key={jobId} jobId={jobId} backTo={backTo} />
}

function ApplicationDetail({ jobId, backTo }: { jobId: string; backTo: string }) {
  const navigate = useNavigate()
  const detail = useApplicationDetail(jobId)
  const deletion = useDeleteApplication()
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  if (detail.isPending) {
    return <LoadingSpinner />
  }
  if (detail.isError) {
    if (detail.error instanceof ApiError && detail.error.status === 404) {
      // Also the answer for another user's application: the backend does not reveal it exists.
      return <ApplicationNotFound backTo={backTo} />
    }
    return (
      <div className="alert alert-warning" role="alert">
        <p>Could not load this application. {detail.error.message}</p>
        <button
          type="button"
          className="btn btn-outline-dark btn-sm"
          onClick={() => void detail.refetch()}
        >
          Try again
        </button>
      </div>
    )
  }

  const application = detail.data
  const url = safeExternalUrl(application.job_url)

  return (
    <>
      <p>
        <Link to={backTo}>← All applications</Link>
      </p>

      <div className="d-flex flex-wrap align-items-center gap-3 mb-1">
        <h1 className="h3 mb-0">{application.company}</h1>
        <StatusBadge status={application.status} />
      </div>
      <p className="lead mb-4">{application.job_title}</p>

      <dl className="row mb-4">
        <dt className="col-sm-3">Location</dt>
        <dd className="col-sm-9">{application.location ?? EMPTY}</dd>
        <dt className="col-sm-3">Job posting</dt>
        <dd className="col-sm-9 text-break">
          {url ? (
            <a href={url} target="_blank" rel="noopener noreferrer">
              {url}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          ) : (
            EMPTY
          )}
        </dd>
        <dt className="col-sm-3">Applied</dt>
        <dd className="col-sm-9">{formatDate(application.applied_date)}</dd>
        <dt className="col-sm-3">Follow-up</dt>
        <dd className="col-sm-9">{formatDate(application.follow_up_date)}</dd>
        <dt className="col-sm-3">Added</dt>
        <dd className="col-sm-9">{formatDateTime(application.created_on)}</dd>
        <dt className="col-sm-3">Last updated</dt>
        <dd className="col-sm-9">{formatDateTime(application.last_updated_on)}</dd>
      </dl>

      <TextSection title="Description" text={application.description} />
      <TextSection title="Notes" text={application.notes} />

      <h2 className="h5">Status history</h2>
      <div className="mb-4">
        <StatusHistory entries={application.history} />
      </div>

      {deletion.isError && (
        <div className="alert alert-danger" role="alert">
          Could not delete this application. {deletion.error.message}
        </div>
      )}

      {confirmingDelete ? (
        <div className="alert alert-danger" role="alertdialog" aria-labelledby="delete-question">
          <p id="delete-question">
            Delete this application and its status history? This cannot be undone.
          </p>
          <div className="d-flex gap-2">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={deletion.isPending}
              onClick={() =>
                deletion.mutate(jobId, {
                  onSuccess: () => void navigate(backTo, { replace: true }),
                })
              }
            >
              {deletion.isPending ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm"
              disabled={deletion.isPending}
              onClick={() => setConfirmingDelete(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="d-flex gap-2">
          {/* The list's filters travel along, so "All applications" still returns to them. */}
          <Link
            className="btn btn-primary"
            to={`/applications/${jobId}/edit`}
            state={{ listSearch: backTo.slice(1) }}
          >
            Edit
          </Link>
          <button
            type="button"
            className="btn btn-outline-danger"
            onClick={() => setConfirmingDelete(true)}
          >
            Delete
          </button>
        </div>
      )}
    </>
  )
}

/** Long user text: shown as plain text with its line breaks, never as HTML. */
function TextSection({ title, text }: { title: string; text: string | null }) {
  return (
    <section className="mb-4">
      <h2 className="h5">{title}</h2>
      {text ? (
        <p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>
          {text}
        </p>
      ) : (
        <p className="text-body-secondary mb-0">{EMPTY}</p>
      )}
    </section>
  )
}
