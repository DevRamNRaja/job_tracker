import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

import { ApiError, UNKNOWN_ERROR_MESSAGE } from '../api/errors'

/**
 * Shows a failed request's errors in the form.
 *
 * Field errors from a 422 go under their input when the form has that field.
 * Returns the message for the top of the form, or null when every error found its field.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  formFields: readonly Path<T>[],
): string | null {
  if (!(error instanceof ApiError)) {
    return UNKNOWN_ERROR_MESSAGE
  }
  if (error.fieldErrors.length === 0) {
    return error.message
  }

  const unmatched: string[] = []
  for (const fieldError of error.fieldErrors) {
    const field = formFields.find((name) => name === fieldError.field)
    if (field) {
      setError(field, { type: 'server', message: fieldError.message })
    } else {
      unmatched.push(fieldError.message)
    }
  }
  return unmatched.length > 0 ? unmatched.join(' ') : null
}
