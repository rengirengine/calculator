import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: {
    // The dev server of `npm run dev`, which serves the web app on port 5173,
    // forwards requests under /api to the Go server on port 8080. The
    // production build does not use a proxy, because the Go server serves both
    // the web app and the API.
    proxy: { '/api': 'http://localhost:8080' },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./vitest.setup.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/calculator/testing.ts'],
      // Besides the summary that `text` prints to the terminal, `html` writes
      // coverage/index.html for browsers, whereas `cobertura` writes
      // coverage/cobertura-coverage.xml for GitLab.
      reporter: ['text', 'html', 'cobertura'],
      thresholds: { statements: 95, branches: 95, functions: 95, lines: 95 },
    },
  },
})
