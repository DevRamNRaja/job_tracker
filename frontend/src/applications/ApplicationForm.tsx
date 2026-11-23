import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'

import { FormField } from '../components/FormField'
import { TextAreaField } from '../components/TextAreaField'
import { applyServerErrors } from '../forms/applyServerErrors'
import {
  DESCRIPTION_MAX_LENGTH,
  FORM_FIELDS,
  NOTES_MAX_LENGTH,
  applicationFormSchema,
  characterCount,
  type ApplicationFormInput,
  type ApplicationFormValues,
} from './applicationFormSchema'

interface ApplicationFormProps {
  defaultValues: ApplicationFormInput
  /** Only after the status left SAVED; the status change itself sets it (PR 6). */
  showAppliedDate: boolean
  submitLabel: string
  cancelTo: string
  cancelState?: unknown
  /** Throws ApiError on failure; its messages are shown in the form. */
  onSubmit: (values: ApplicationFormValues) => Promise<void>
}

/** Shared by "Add application" and "Edit application". */
export function ApplicationForm({
  defaultValues,
  showAppliedDate,
  submitLabel,
  cancelTo,
  cancelState,
  onSubmit,
}: ApplicationFormProps) {
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(applicationFormSchema), defaultValues })
  const description = useWatch({ control, name: 'description' })
  const notes = useWatch({ control, name: 'notes' })

  const submit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      await onSubmit(values)
    } catch (error) {
      setFormError(applyServerErrors(error, setError, FORM_FIELDS))
    }
  })

  return (
    <form onSubmit={submit} noValidate>
      {formError && (
        <div className="alert alert-danger" role="alert">
          {formError}
        </div>
      )}

      <div className="row">
        <div className="col-md-6">
          <FormField
            id="company"
            label="Company"
            registration={register('company')}
            error={errors.company?.message}
          />
        </div>
        <div className="col-md-6">
          <FormField
            id="job_title"
            label="Job title"
            registration={register('job_title')}
            error={errors.job_title?.message}
          />
        </div>
        <div className="col-md-6">
          <FormField
            id="location"
            label="Location (optional)"
            registration={register('location')}
            error={errors.location?.message}
          />
        </div>
        <div className="col-md-6">
          <FormField
            id="job_url"
            label="Link to the job posting (optional)"
            type="url"
            placeholder="https://"
            registration={register('job_url')}
            error={errors.job_url?.message}
          />
        </div>
        {showAppliedDate && (
          <div className="col-md-6">
            <FormField
              id="applied_date"
              label="Applied on"
              type="date"
              registration={register('applied_date')}
              error={errors.applied_date?.message}
            />
          </div>
        )}
        <div className="col-md-6">
          <FormField
            id="follow_up_date"
            label="Follow up on (optional)"
            type="date"
            registration={register('follow_up_date')}
            error={errors.follow_up_date?.message}
          />
        </div>
      </div>

      <TextAreaField
        id="description"
        label="Job description (optional)"
        rows={6}
        registration={register('description')}
        error={errors.description?.message}
        usedCharacters={characterCount(description)}
        maxCharacters={DESCRIPTION_MAX_LENGTH}
      />
      <TextAreaField
        id="notes"
        label="Notes (optional)"
        rows={4}
        registration={register('notes')}
        error={errors.notes?.message}
        usedCharacters={characterCount(notes)}
        maxCharacters={NOTES_MAX_LENGTH}
      />

      <div className="d-flex gap-2 mt-2">
        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : submitLabel}
        </button>
        <Link className="btn btn-outline-secondary" to={cancelTo} state={cancelState}>
          Cancel
        </Link>
      </div>
    </form>
  )
}
