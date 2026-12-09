import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, expect, vi } from 'vitest'

// Testing Library performs the next two steps automatically only if `afterEach`
// is a global function. Because `afterEach` is an import in Vitest, the steps
// are performed here.
//
// With this global variable, React warns about state updates outside act().
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
// cleanup unmounts the rendered components after each test.
afterEach(cleanup)

// Tests fail if they call console.error or console.warn. Without this check, a
// test would pass even if React reported a problem, such as a state update
// outside act(), with console.error.
const watchConsole = () => [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')]
let watched: ReturnType<typeof watchConsole> = []

beforeEach(() => {
  watched = watchConsole()
})

afterEach(() => {
  for (const spy of watched) expect(spy).not.toHaveBeenCalled()
})
