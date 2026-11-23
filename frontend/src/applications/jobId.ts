// The backend's ids are UUIDs. Checking first avoids a request (and a 422) for a broken link.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isJobId(value: string): boolean {
  return UUID.test(value)
}
