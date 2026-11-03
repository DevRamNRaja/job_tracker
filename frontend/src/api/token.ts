// The access token lives in localStorage so a page reload keeps the user logged in.
// Trade-off (see status doc): any XSS bug could read it. Never use dangerouslySetInnerHTML.
//
// Every access is wrapped in try/catch: storage can be blocked (privacy settings, some
// private windows) and then throws. The app must still work, just without surviving reloads.

const TOKEN_KEY = 'jobtracker.accessToken'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // Storage blocked: the user stays logged out after a reload. Nothing else to do.
  }
}

export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage blocked: there is no stored token to remove.
  }
}
