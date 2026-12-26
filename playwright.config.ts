import { defineConfig } from '@playwright/test'

// Smoke tests run in CI (this repo's dev machine has no Chromium). They need only a built app.
export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
})
