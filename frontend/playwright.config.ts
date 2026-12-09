import { defineConfig, devices } from '@playwright/test'

/**
 * This configuration applies to the end-to-end tests in e2e/. The tests use the
 * Go server, which serves the built web app and the API.
 *
 * If E2E_BASE_URL is not set, Playwright builds the web app and starts the Go
 * server on port 8090 with `go run`, which it stops after the tests.
 *
 * If E2E_BASE_URL is set, Playwright does not start a server and tests the
 * server at that URL. In the GitLab pipeline, the variable contains the address
 * of a service container that runs the image from the build stage.
 */

const LOCAL_SERVER = '127.0.0.1:8090'
const baseURL = process.env.E2E_BASE_URL

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // In CI, a `test.only` in the source code is an error.
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['junit', { outputFile: 'e2e-results.xml' }]] : 'list',
  use: { baseURL: baseURL ?? `http://${LOCAL_SERVER}` },

  // Each test runs twice, once in a desktop browser window and once in a
  // phone-sized viewport with touch input.
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],

  ...(baseURL
    ? {}
    : {
        webServer: {
          command: `npm run build && go -C ../backend run . -address ${LOCAL_SERVER} -static ../frontend/dist`,
          url: `http://${LOCAL_SERVER}/healthz`,
          reuseExistingServer: !process.env.CI,
        },
      }),
})
