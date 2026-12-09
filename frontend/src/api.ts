/**
 * This module contains the HTTP client for the calculator API.
 *
 * `calculateVia(fetch)` returns a function that sends one calculation as
 * `POST /api/v1/operations/{operation}` with a JSON body such as
 * `{"operands": ["0.1", "0.2"]}`. The promise that this function returns is
 * never rejected. It resolves to `{ ok: true, value }` if the status is 2xx and
 * the body is `{"result": "<decimal>"}`.
 *
 * In all other cases, the promise resolves to `{ ok: false, error }`, where
 * `error` is a message for the user. These cases are a status outside 2xx, a
 * network error, a timeout after 10 seconds, an aborted request and a body that
 * is not JSON in the expected format.
 */

import type { Calculation, Outcome } from './calculator/machine'

export type Calculate = (calculation: Calculation, signal: AbortSignal) => Promise<Outcome>

/**
 * Maps API error codes to the messages that the user sees. For codes that are
 * not in this object, the message from the API response is shown.
 */
const messages: Readonly<Record<string, string>> = {
  division_by_zero: 'Can’t divide by zero',
  undefined_result: 'Not a real number',
  out_of_range: 'Out of range',
}

const UNREACHABLE = 'Can’t reach the calculator service'
const UNEXPECTED = 'The calculator service gave an unexpected answer'
const TIMEOUT_MS = 10_000

const failed = (error: string): Outcome => ({ ok: false, error })

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/**
 * Tests whether a value is a string in the result format of the API, such as
 * "-12.5" or "1.5E+40".
 */
const isDecimal = (value: unknown): value is string =>
  typeof value === 'string' && /^-?\d+(\.\d+)?(E[+-]?\d+)?$/.test(value)

const success = (body: unknown): Outcome =>
  isRecord(body) && isDecimal(body.result) ? { ok: true, value: body.result } : failed(UNEXPECTED)

/**
 * Converts an error body `{"error": {"code": "…", "message": "…"}}` to a failed
 * outcome. The error text is the entry of `messages` for the code or, if
 * `messages` does not contain the code, the message from the body. If the body
 * does not contain a message either, the error text is `UNEXPECTED`.
 */
const failure = (body: unknown): Outcome => {
  const error = isRecord(body) && isRecord(body.error) ? body.error : {}
  const forCode = typeof error.code === 'string' ? messages[error.code] : undefined
  const fromBody = typeof error.message === 'string' ? error.message : undefined
  return failed(forCode ?? fromBody ?? UNEXPECTED)
}

/**
 * Returns the function that sends calculations with the given `fetch`,
 * which is a parameter because the tests pass a fake one.
 */
export const calculateVia =
  (fetch: typeof globalThis.fetch): Calculate =>
  async ({ operation, operands }, signal) => {
    try {
      const response = await fetch(`/api/v1/operations/${operation}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operands }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      })
      const body: unknown = await response.json()
      return response.ok ? success(body) : failure(body)
    } catch {
      return failed(UNREACHABLE)
    }
  }
