import { STATUS_BADGE_CLASSES, STATUS_LABELS } from './format'
import type { ApplicationStatus } from './listState'

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <span className={`badge ${STATUS_BADGE_CLASSES[status]}`}>{STATUS_LABELS[status]}</span>
}
