import type { components } from '../api/schema'
import { EMPTY, formatDate, formatDateTime, safeExternalUrl } from './format'
import { StatusBadge } from './StatusBadge'

type ApplicationSummary = components['schemas']['ApplicationSummary']

export function ApplicationsTable({ items }: { items: ApplicationSummary[] }) {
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
                <td className="fw-semibold">{application.company}</td>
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
