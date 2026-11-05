import type { components } from '../api/schema'
import { STATUS_LABELS, formatDateTime } from './format'

type StatusHistoryEntry = components['schemas']['StatusHistoryRead']

/** Timeline of status changes, oldest first. The first entry has no old status. */
export function StatusHistory({ entries }: { entries: StatusHistoryEntry[] }) {
  const ordered = [...entries].sort((a, b) => a.changed_on.localeCompare(b.changed_on))

  return (
    <ol className="list-group list-group-numbered">
      {ordered.map((entry) => (
        <li
          key={`${entry.changed_on}-${entry.new_status}`}
          className="list-group-item d-flex justify-content-between"
        >
          <span className="ms-2 me-auto">
            {entry.old_status === null
              ? `Added as ${STATUS_LABELS[entry.new_status]}`
              : `${STATUS_LABELS[entry.old_status]} → ${STATUS_LABELS[entry.new_status]}`}
          </span>
          <span className="text-body-secondary">{formatDateTime(entry.changed_on)}</span>
        </li>
      ))}
    </ol>
  )
}
