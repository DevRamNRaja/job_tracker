import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Dev only: the browser calls /api on :5173, Vite forwards it to FastAPI.
      // Same origin in the browser, so no CORS during development.
      '/api': 'http://127.0.0.1:8000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // West of UTC on purpose: date bugs ("2026-11-04" shown as 3 Nov) only appear there.
    // Without this, tests would pass in Berlin and in CI (UTC) and miss them.
    env: { TZ: 'America/Los_Angeles' },
  },
})
