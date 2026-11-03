// Turns every failed API call into one error type, so pages never parse response bodies.
//
// The backend sends two shapes (see core/exceptions.py and the 422 handler):
//   app errors: {"detail": "Email already registered"}
//   validation: {"detail": [{"loc": ["body", "email"], "msg": "...", "type": "..."}]}
// Anything else (an HTML page from a proxy, an empty body) gets a generic message.

export interface FieldError {
  /** Field path without the "body"/"query"/"path" prefix, e.g. "email". Empty = whole form. */
  field: string
  message: string
}

/** status 0 = the request never got a response (offline, server down, DNS). */
export class ApiError extends Error {
  readonly status: number
  readonly fieldErrors: FieldError[]

  constructor(
    status: number,
    message: string,
    fieldErrors: FieldError[] = [],
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export const NETWORK_ERROR_MESSAGE = 'Cannot reach the server. Check your connection and try again.'
export const VALIDATION_ERROR_MESSAGE = 'Please check the highlighted fields.'
export const SERVER_ERROR_MESSAGE = 'The server had a problem. Please try again later.'
export const UNKNOWN_ERROR_MESSAGE = 'Something went wrong. Please try again.'

const LOCATION_PREFIXES = new Set(['body', 'query', 'path', 'header', 'cookie'])
// Pydantic puts this in front of messages raised by our own validators (e.g. password rules).
const PYDANTIC_VALUE_ERROR_PREFIX = 'Value error, '

interface ValidationItem {
  loc: (string | number)[]
  msg: string
}

export function toApiError(status: number, body: unknown): ApiError {
  const detail = isRecord(body) ? body.detail : undefined

  if (typeof detail === 'string') {
    return new ApiError(status, detail)
  }

  if (Array.isArray(detail)) {
    const fieldErrors = detail.filter(isValidationItem).map((item) => ({
      field: fieldPath(item.loc),
      message: stripValueErrorPrefix(item.msg),
    }))
    return new ApiError(status, VALIDATION_ERROR_MESSAGE, fieldErrors)
  }

  return new ApiError(status, status >= 500 ? SERVER_ERROR_MESSAGE : UNKNOWN_ERROR_MESSAGE)
}

function fieldPath(loc: (string | number)[]): string {
  const parts = LOCATION_PREFIXES.has(String(loc[0])) ? loc.slice(1) : loc
  return parts.join('.')
}

function stripValueErrorPrefix(message: string): string {
  return message.startsWith(PYDANTIC_VALUE_ERROR_PREFIX)
    ? message.slice(PYDANTIC_VALUE_ERROR_PREFIX.length)
    : message
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isValidationItem(value: unknown): value is ValidationItem {
  return isRecord(value) && Array.isArray(value.loc) && typeof value.msg === 'string'
}
