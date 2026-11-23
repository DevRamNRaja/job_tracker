import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'

import { LoadingSpinner } from '../components/LoadingSpinner'
import { ApplicationsTable } from './ApplicationsTable'
import { STATUS_LABELS } from './format'
import {
  SEARCH_MAX_LENGTH,
  SORT_OPTIONS,
  STATUSES,
  isSortKey,
  isStatus,
  readListState,
  writeListState,
  type ListState,
} from './listState'
import { Pagination } from './Pagination'
import { useApplicationList } from './queries'

export function ApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const listState = readListState(searchParams)
  const list = useApplicationList(listState)
  const hasFilters = listState.status !== null || listState.search !== ''
  // Passed along in links, so "All applications" on later pages returns to this exact view.
  const listSearch = searchParams.size > 0 ? `?${searchParams}` : ''

  /** Any change of filter, search or sort starts again at page 1. */
  function updateList(changes: Partial<ListState>) {
    setSearchParams(writeListState({ ...listState, page: 1, ...changes }))
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const search = String(new FormData(event.currentTarget).get('q') ?? '').trim()
    updateList({ search })
  }

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <h1 className="h3 mb-0">Applications</h1>
        <Link className="btn btn-primary" to="/applications/new" state={{ listSearch }}>
          Add application
        </Link>
      </div>

      <div className="row g-2 mb-3">
        <form role="search" className="col-md-6 d-flex gap-2" onSubmit={handleSearch}>
          {/* key: a new URL search (back button, "clear filters") resets the field */}
          <input
            key={listState.search}
            name="q"
            type="search"
            className="form-control"
            placeholder="Search company or job title"
            aria-label="Search company or job title"
            maxLength={SEARCH_MAX_LENGTH}
            defaultValue={listState.search}
          />
          <button type="submit" className="btn btn-outline-primary">
            Search
          </button>
        </form>
        <div className="col-6 col-md-3">
          <select
            className="form-select"
            aria-label="Filter by status"
            value={listState.status ?? ''}
            onChange={(event) =>
              updateList({ status: isStatus(event.target.value) ? event.target.value : null })
            }
          >
            <option value="">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="col-6 col-md-3">
          <select
            className="form-select"
            aria-label="Sort by"
            value={listState.sort}
            onChange={(event) => {
              if (isSortKey(event.target.value)) updateList({ sort: event.target.value })
            }}
          >
            {Object.entries(SORT_OPTIONS).map(([key, option]) => (
              <option key={key} value={key}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {list.isPending ? (
        <LoadingSpinner />
      ) : list.isError ? (
        <div className="alert alert-warning" role="alert">
          <p>Could not load your applications. {list.error.message}</p>
          <button
            type="button"
            className="btn btn-outline-dark btn-sm"
            onClick={() => void list.refetch()}
          >
            Try again
          </button>
        </div>
      ) : list.data.total === 0 && !hasFilters ? (
        <p className="text-body-secondary">
          No applications yet. <Link to="/applications/new">Add your first one</Link>
        </p>
      ) : list.data.total === 0 ? (
        <p className="text-body-secondary">
          No applications match these filters.{' '}
          <button
            type="button"
            className="btn btn-link p-0 align-baseline"
            onClick={() => setSearchParams({})}
          >
            Clear filters
          </button>
        </p>
      ) : list.data.items.length === 0 ? (
        // e.g. an old link to page 5 after applications were deleted
        <p className="text-body-secondary">
          This page is empty.{' '}
          <button
            type="button"
            className="btn btn-link p-0 align-baseline"
            onClick={() => updateList({})}
          >
            Go to the first page
          </button>
        </p>
      ) : (
        // Dimmed while the next page loads; the old rows stay visible meanwhile.
        <div
          style={{ opacity: list.isPlaceholderData ? 0.6 : 1 }}
          aria-busy={list.isPlaceholderData}
        >
          <ApplicationsTable items={list.data.items} listSearch={listSearch} />
          <Pagination
            page={listState.page}
            total={list.data.total}
            shownOnPage={list.data.items.length}
            onPageChange={(page) => setSearchParams(writeListState({ ...listState, page }))}
          />
        </div>
      )}
    </>
  )
}
