import { PAGE_SIZE } from './listState'

interface PaginationProps {
  page: number
  total: number
  shownOnPage: number
  onPageChange: (page: number) => void
}

export function Pagination({ page, total, shownOnPage, onPageChange }: PaginationProps) {
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const first = (page - 1) * PAGE_SIZE + 1
  const last = first + shownOnPage - 1

  return (
    <nav aria-label="Pagination" className="d-flex justify-content-between align-items-center">
      <span className="text-body-secondary">
        Showing {first}–{last} of {total}
      </span>
      <div className="btn-group">
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn btn-outline-secondary btn-sm"
          disabled={page >= lastPage}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  )
}
