import { useLocation, useNavigate } from 'react-router'

import { ApplicationForm } from './ApplicationForm'
import { EMPTY_APPLICATION_FORM, toCreateRequest } from './applicationFormSchema'
import { listPathFrom } from './listState'
import { useCreateApplication } from './queries'

export function NewApplicationPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const backTo = listPathFrom(location.state)
  const create = useCreateApplication()

  return (
    <>
      <h1 className="h3 mb-4">Add application</h1>
      <ApplicationForm
        defaultValues={EMPTY_APPLICATION_FORM}
        showAppliedDate={false}
        submitLabel="Add application"
        cancelTo={backTo}
        onSubmit={async (values) => {
          const created = await create.mutateAsync(toCreateRequest(values))
          // replace: "back" from the new application skips the empty form.
          await navigate(`/applications/${created.job_id}`, {
            replace: true,
            state: { listSearch: backTo.slice(1) },
          })
        }}
      />
    </>
  )
}
