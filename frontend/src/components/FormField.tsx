import type { InputHTMLAttributes, ReactNode } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  registration: UseFormRegisterReturn
  error?: string
  /** Extra content below the input, e.g. the password checklist. */
  children?: ReactNode
}

/** Label, input and error message with Bootstrap styles, linked for screen readers. */
export function FormField({
  id,
  label,
  registration,
  error,
  children,
  ...inputProps
}: FormFieldProps) {
  const errorId = `${id}-error`
  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      <input
        id={id}
        className={error ? 'form-control is-invalid' : 'form-control'}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
        {...registration}
      />
      {error && (
        <div id={errorId} className="invalid-feedback">
          {error}
        </div>
      )}
      {children}
    </div>
  )
}
