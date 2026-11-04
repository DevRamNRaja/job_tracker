// Adds DOM matchers like toBeInTheDocument() to Vitest's expect, with types.
import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Testing Library only cleans up automatically when test globals are enabled; ours are not.
// Without this, every rendered app would stay in the DOM and leak into the next test.
afterEach(() => {
  cleanup()
})
