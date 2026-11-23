import type { TextareaHTMLAttributes } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string
  label: string
  registration: UseFormRegisterReturn
  error?: string
  /** Shown as "used / limit" below the field. */
  usedCharacters: number
  maxCharacters: number
}

/** Like FormField, for long text, with a live character count. */
export function TextAreaField({
  id,
  label,
  registration,
  error,
  usedCharacters,
  maxCharacters,
  ...textareaProps
}: TextAreaFieldProps) {
  const errorId = `${id}-error`
  const countId = `${id}-count`
  const overLimit = usedCharacters > maxCharacters
  return (
    <div className="mb-3">
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      <textarea
        id={id}
        className={error ? 'form-control is-invalid' : 'form-control'}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${errorId} ${countId}` : countId}
        {...textareaProps}
        {...registration}
      />
      {error && (
        <div id={errorId} className="invalid-feedback">
          {error}
        </div>
      )}
      <div id={countId} className={`form-text text-end ${overLimit ? 'text-danger' : ''}`}>
        {usedCharacters.toLocaleString('en-GB')} / {maxCharacters.toLocaleString('en-GB')}
      </div>
    </div>
  )
}
