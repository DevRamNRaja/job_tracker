import { Link } from 'react-router'

import type { components } from '../api/schema'
import { EMPTY, formatDate, formatDateTime, safeExternalUrl } from './format'
import { StatusBadge } from './StatusBadge'

type ApplicationSummary = components['schemas']['ApplicationSummary']

interface ApplicationsTableProps {
  items: ApplicationSummary[]
  /** The list's current search string, so the detail page can link back to the same view. */
  listSearch: string
}

export function ApplicationsTable({ items, listSearch }: ApplicationsTableProps) {
  return (
    <div className="table-responsive">
      <table className="table table-hover align-middle">
        <thead>
          <tr>
            <th scope="col">Company</th>
            <th scope="col">Job title</th>
            <th scope="col">Location</th>
            <th scope="col">Status</th>
            <th scope="col">Applied</th>
            <th scope="col">Follow-up</th>
            <th scope="col">Updated</th>
          </tr>
        </thead>
        <tbody>
          {items.map((application) => {
            const url = safeExternalUrl(application.job_url)
            return (
              <tr key={application.job_id}>
                <td className="fw-semibold">
                  <Link to={`/applications/${application.job_id}`} state={{ listSearch }}>
                    {application.company}
                  </Link>
                </td>
                <td>
                  {url ? (
                    // noopener noreferrer: the job site gets no access to this tab.
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {application.job_title}
                      <span className="visually-hidden"> (opens the job posting in a new tab)</span>
                    </a>
                  ) : (
                    application.job_title
                  )}
                </td>
                <td>{application.location ?? EMPTY}</td>
                <td>
                  <StatusBadge status={application.status} />
                </td>
                <td>{formatDate(application.applied_date)}</td>
                <td>{formatDate(application.follow_up_date)}</td>
                <td>{formatDateTime(application.last_updated_on)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
