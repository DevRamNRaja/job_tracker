/**
 * Where to go after login: the page the user asked for before being sent to /login.
 *
 * Only paths inside this app. "//evil.com" is a full URL to another site in a browser
 * ("protocol-relative"), so it is refused like any other non-path value (open redirect).
 */
export function getRedirectTarget(locationState: unknown): string {
  if (typeof locationState === 'object' && locationState !== null && 'from' in locationState) {
    const { from } = locationState
    if (
      typeof from === 'string' &&
      from.startsWith('/') &&
      !from.startsWith('//') &&
      !from.startsWith('/\\')
    ) {
      return from
    }
  }
  return '/'
}
