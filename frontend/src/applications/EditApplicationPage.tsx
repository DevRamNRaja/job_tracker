import { useLocation, useNavigate, useParams } from 'react-router'

import { ApiError } from '../api/errors'
import type { components } from '../api/schema'
import { LoadingSpinner } from '../components/LoadingSpinner'
import { ApplicationForm } from './ApplicationForm'
import { toFormInput, toUpdateRequest } from './applicationFormSchema'
import { ApplicationNotFound } from './ApplicationNotFound'
import { isJobId } from './jobId'
import { listPathFrom } from './listState'
import { useApplicationDetail, useUpdateApplication } from './queries'

type ApplicationDetail = components['schemas']['ApplicationDetail']

export function EditApplicationPage() {
  const { jobId = '' } = useParams()
  const location = useLocation()
  const backTo = listPathFrom(location.state)

  if (!isJobId(jobId)) {
    return <ApplicationNotFound backTo={backTo} />
  }
  return <EditApplication key={jobId} jobId={jobId} backTo={backTo} />
}

function EditApplication({ jobId, backTo }: { jobId: string; backTo: string }) {
  const detail = useApplicationDetail(jobId)

  if (detail.isPending) {
    return <LoadingSpinner />
  }
  if (detail.isError) {
    if (detail.error instanceof ApiError && detail.error.status === 404) {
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
  // Rendered only once the data is there, so the form starts with the stored values.
  return <EditForm application={detail.data} backTo={backTo} />
}

function EditForm({ application, backTo }: { application: ApplicationDetail; backTo: string }) {
  const navigate = useNavigate()
  const update = useUpdateApplication(application.job_id)
  const detailPath = `/applications/${application.job_id}`
  const linkState = { listSearch: backTo.slice(1) }
  const showAppliedDate = application.status !== 'SAVED'

  return (
    <>
      <h1 className="h3 mb-4">Edit application</h1>
      <ApplicationForm
        defaultValues={toFormInput(application)}
        showAppliedDate={showAppliedDate}
        submitLabel="Save changes"
        cancelTo={detailPath}
        cancelState={linkState}
        onSubmit={async (values) => {
          await update.mutateAsync(toUpdateRequest(values, showAppliedDate))
          // replace: "back" from the detail page skips the form that was just saved.
          await navigate(detailPath, { replace: true, state: linkState })
        }}
      />
    </>
  )
}
