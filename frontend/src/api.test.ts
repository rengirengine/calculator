import { describe, expect, test, vi } from 'vitest'
import { calculateVia } from './api'

const sum = { operation: 'add', operands: ['0.1', '0.2'] } as const

/** Returns a fake `fetch` that responds to every request with the given status and JSON body. */
const respondingWith = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(() => Promise.resolve(new Response(JSON.stringify(body), { status })))

/** Sends the addition of 0.1 and 0.2 with the given `fetch` and returns the outcome. */
const calculate = (fetch: typeof globalThis.fetch) =>
  calculateVia(fetch)(sum, new AbortController().signal)

describe('request', () => {
  test('is a POST to /operations/{operation} with the operands as JSON', async () => {
    const fetch = respondingWith(200, { result: '0.3' })
    await calculate(fetch)

    const [url, init] = fetch.mock.calls[0] ?? []
    expect(url).toBe('/api/v1/operations/add')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
    expect(init?.body).toBe('{"operands":["0.1","0.2"]}')
  })

  test('is aborted when the caller aborts its signal', async () => {
    const fetch = respondingWith(200, { result: '0.3' })
    const controller = new AbortController()
    await calculateVia(fetch)(sum, controller.signal)

    const signal = fetch.mock.calls[0]?.[1]?.signal
    expect(signal?.aborted).toBe(false)
    controller.abort()
    expect(signal?.aborted).toBe(true)
  })
})

describe('outcome', () => {
  test('is the result string of a 200 response', async () => {
    expect(await calculate(respondingWith(200, { result: '0.3' }))).toEqual({
      ok: true,
      value: '0.3',
    })
  })

  test.each([
    ['division_by_zero', 'Can’t divide by zero'],
    ['undefined_result', 'Not a real number'],
    ['out_of_range', 'Out of range'],
  ])('replaces the API message for %s with a shorter one', async (code, message) => {
    const fetch = respondingWith(422, { error: { code, message: 'The message sent by the API.' } })
    expect(await calculate(fetch)).toEqual({ ok: false, error: message })
  })

  test('is the message sent by the API for any other error code', async () => {
    const fetch = respondingWith(422, {
      error: { code: 'invalid_operand', message: 'Operand 1 is not a number.' },
    })
    expect(await calculate(fetch)).toEqual({ ok: false, error: 'Operand 1 is not a number.' })
  })

  test.each([
    ['a 200 response without a result', 200, {}],
    ['a result that is a JSON number', 200, { result: 0.3 }],
    ['a result that is not a decimal', 200, { result: 'NaN' }],
    ['an error response without an error object', 500, { oops: true }],
  ])('is a generic error for %s', async (_, status, body) => {
    const outcome = await calculate(respondingWith(status, body))
    expect(outcome).toEqual({
      ok: false,
      error: 'The calculator service gave an unexpected answer',
    })
  })

  test.each([
    ['fetch rejects', () => Promise.reject(new TypeError('Failed to fetch'))],
    [
      'the response body is not JSON',
      () => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 })),
    ],
  ])('is "can\'t reach the service" when %s', async (_, respond) => {
    const outcome = await calculate(vi.fn<typeof fetch>(respond))
    expect(outcome).toEqual({ ok: false, error: 'Can’t reach the calculator service' })
  })
})
