import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['{packages,apps}/*/test/**/*.test.ts'],
    // CI machines can be slower than the default of 5 seconds allows.
    testTimeout: 20_000,
    coverage: {
      include: ['packages/*/src/**/*.ts', 'apps/api/src/**/*.ts'],
      // Only starts the server. The CI tests of the container cover it.
      exclude: ['apps/api/src/main.ts'],
      reporter: ['text', 'html'],
      thresholds: { lines: 95, branches: 90 },
    },
  },
})
