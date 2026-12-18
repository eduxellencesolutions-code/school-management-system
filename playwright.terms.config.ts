import { defineConfig } from '@playwright/test'

// Separate from your main config so the broken global setup does not block these tests.
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /(term-scores|messaging-flows|optout-flow|addons-domains-smoke|domains-flow|website-builder|staff-invitations)\.spec\.ts/,
  timeout: 120_000,
  workers: 1,
  fullyParallel: false,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev',
    url: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
