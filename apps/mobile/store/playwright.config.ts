import { defineConfig } from '@playwright/test'
import base from '../playwright.config'

/**
 * Renders the store images with `npm run screenshots`. Image size is the viewport times
 * the scale factor.
 */
export default defineConfig({
  ...base,
  testDir: '.',
  outputDir: '../test-results/store',
  ...(base.webServer && !Array.isArray(base.webServer)
    ? { webServer: { ...base.webServer, cwd: '..' } }
    : {}),
  projects: [
    // iPhone 6.9 inch, 1320 × 2868 pixels
    { name: 'iphone', use: { viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 } },
    // iPad 13 inch, 2064 × 2752 pixels
    { name: 'ipad', use: { viewport: { width: 1032, height: 1376 }, deviceScaleFactor: 2 } },
    // Google Play rejects images more than twice as tall as wide.
    { name: 'android', use: { viewport: { width: 440, height: 880 }, deviceScaleFactor: 3 } },
  ],
})
