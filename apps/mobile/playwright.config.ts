import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests of the web version. Run `npm run build:web` first.
 *
 * By default, Playwright starts a test server. With E2E_BASE_URL, it tests that server
 * and reads the sign-in codes from Mailpit at MAILPIT_URL, as in CI.
 */

const PORT = '8788'
const baseURL = process.env['E2E_BASE_URL']
const isCI = process.env['CI'] !== undefined

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Rejects a forgotten `test.only`.
  forbidOnly: isCI,
  reporter: isCI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: baseURL ?? `http://127.0.0.1:${PORT}`,
    locale: 'en-US',
    // Reports missing elements before the test times out.
    actionTimeout: 5000,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  ...(baseURL === undefined
    ? {
        webServer: {
          command: 'node ../api/test/webServer.ts',
          env: { PORT },
          url: `http://127.0.0.1:${PORT}/healthz`,
        },
      }
    : {}),
})
