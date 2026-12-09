/**
 * This file contains property-based tests of the state machine. For each test,
 * fast-check generates 100 random key sequences, for all of which the assertion
 * of the test must hold.
 */

import fc from 'fast-check'
import { expect, test } from 'vitest'
import { readout } from './format'
import { keycaps } from './keycaps'
import {
  initial,
  MAX_DIGITS,
  press,
  settle,
  type Calculation,
  type Key,
  type Outcome,
} from './machine'
import { arithmetic, settleAll } from './testing'

const line = { calculation: { operation: 'sqrt', operands: ['9'] }, result: '3' } as const

/** Generates any keypad key, or the recall of a history item. */
const anyKey: fc.Arbitrary<Key> = fc.constantFrom(...keycaps.map(({ key }) => key), {
  kind: 'recall',
  line,
})

/**
 * Generates any key except Clear, which is the only key that is not queued
 * while a calculation is pending.
 */
const queuedKey = anyKey.filter((key) => key.kind !== 'clear')

/**
 * Returns the outcome of the fake API `arithmetic`, with "0" in place of an
 * error. Since the queued keys are discarded after a failed calculation, the
 * final state would otherwise depend on the time at which an outcome arrives.
 * In that case, the first property below would not hold.
 */
const neverFails = (calculation: Calculation): Outcome => {
  const outcome = arithmetic(calculation)
  return outcome.ok ? outcome : { ok: true, value: '0' }
}

test('the final state does not depend on when the results arrive', () => {
  fc.assert(
    fc.property(fc.array(fc.tuple(queuedKey, fc.boolean())), (presses) => {
      const immediate = presses.reduce(
        (state, [key]) => settleAll(press(state, key), neverFails),
        initial,
      )
      const delayed = presses.reduce((state, [key, delay]) => {
        const next = press(state, key)
        return delay ? next : settleAll(next, neverFails)
      }, initial)
      expect(settleAll(delayed, neverFails)).toEqual(immediate)
    }),
  )
})

test('a failed calculation restores the state before the key and adds the error message', () => {
  fc.assert(
    fc.property(fc.array(anyKey), anyKey, (keys, last) => {
      const before = keys.reduce((state, key) => settleAll(press(state, key)), initial)
      const pending = press(before, last)
      fc.pre(pending.pending !== null)
      const failed = settle(pending, pending.pending.calculation, { ok: false, error: 'No' })
      expect(failed).toEqual({ ...before, error: 'No' })
    }),
  )
})

test('after any keys, the display is a number and a typed number has at most 16 digits', () => {
  fc.assert(
    fc.property(fc.array(anyKey, { maxLength: 200 }), (keys) => {
      const state = keys.reduce(
        (current, key) => settleAll(press(current, key), neverFails),
        initial,
      )
      expect(readout(state)).toMatch(/^−?\d[\d,]*(\.\d*)?(E−?\d+)?$/)
      if (state.entry?.kind === 'typed') {
        expect(state.entry.text).toMatch(/^-?\d+(\.\d*)?$/)
        expect(state.entry.text.replace(/\D/g, '').length).toBeLessThanOrEqual(MAX_DIGITS)
      }
    }),
  )
})
