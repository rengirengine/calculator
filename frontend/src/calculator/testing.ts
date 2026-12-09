/**
 * This module contains helpers for the tests, such as a function that converts
 * a string to key presses and a fake API.
 */

import { keycapFor } from './keycaps'
import {
  initial,
  press,
  settle,
  type Calculation,
  type Key,
  type Outcome,
  type State,
} from './machine'

/**
 * Maps characters that a script can contain but that cannot be typed on a
 * keyboard to the keyboard shortcut of the same calculator key.
 */
const aliases: Readonly<Record<string, string>> = {
  '×': '*',
  '÷': '/',
  '−': '-',
  '√': 'r',
  C: 'Escape',
  '⌫': 'Backspace',
}

/**
 * Converts a script such as "12 × 4 =" to a list of keys, with one key per
 * character and spaces ignored. Throws an error for characters that are not
 * calculator keys.
 */
export const keys = (script: string): Key[] =>
  Array.from(script.replaceAll(' ', ''), (glyph) => {
    const key =
      glyph === '±' ? ({ kind: 'negate' } as const) : keycapFor(aliases[glyph] ?? glyph)?.key
    if (!key) throw new Error(`"${glyph}" is not a calculator key`)
    return key
  })

/**
 * Serves as a fake API in the tests. Because it calculates with JavaScript
 * numbers, its results are 64-bit floats instead of exact decimals.
 *
 * Like the client in api.ts, it returns "Can’t divide by zero" for a division
 * by zero and "Out of range" if the result is Infinity or -Infinity. If the
 * result is NaN, as for the square root of a negative number or for a negative
 * number raised to the power 0.5, it returns "Not a real number".
 */
export const arithmetic = ({ operation, operands }: Calculation): Outcome => {
  const [x, y] = operands
  const [a, b] = [Number(x), Number(y)]
  if (operation === 'divide' && b === 0) return { ok: false, error: 'Can’t divide by zero' }
  const results = {
    add: a + b,
    subtract: a - b,
    multiply: a * b,
    divide: a / b,
    power: a ** b,
    sqrt: Math.sqrt(a),
    percentage: (a * b) / 100,
  }
  const result = results[operation]
  if (Number.isNaN(result)) return { ok: false, error: 'Not a real number' }
  if (!Number.isFinite(result)) return { ok: false, error: 'Out of range' }
  return { ok: true, value: String(result) }
}

/** Returns the pending calculation. Throws an error if `state.pending` is null. */
export const requested = (state: State): Calculation => {
  if (!state.pending) throw new Error('No calculation is pending')
  return state.pending.calculation
}

/**
 * Settles the pending calculation with the outcome from `api` repeatedly until
 * `state.pending` is null. The repetition is necessary because another
 * calculation can become pending while `settle` applies the queued keys.
 */
export const settleAll = (state: State, api = arithmetic): State =>
  state.pending
    ? settleAll(settle(state, state.pending.calculation, api(state.pending.calculation)), api)
    : state

/**
 * Returns the state after the keys of `script`, with every calculation
 * settled before the next key is pressed.
 */
export const run = (script: string, from: State = initial, api = arithmetic): State =>
  keys(script).reduce((state, key) => settleAll(press(state, key), api), from)
