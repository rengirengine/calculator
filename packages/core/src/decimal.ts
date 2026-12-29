/**
 * Decimal arithmetic with 34 significant digits, as in IEEE 754 decimal128. 0.1 + 0.2
 * is exactly 0.3.
 */

import { Decimal as DecimalClass } from 'decimal.js'

/**
 * Numbers are strings, such as "-12.5" or "1.5e+40". A float cannot represent every
 * digit of an amount.
 */
export type DecimalText = string

export type Decimal = DecimalClass

export const Decimal = DecimalClass.clone({
  precision: 34,
  rounding: DecimalClass.ROUND_HALF_EVEN,
  maxE: 6144,
  minE: -6143,
  toExpNeg: -7,
  toExpPos: 21,
})

/** Matches "12", "-12.5" and "1.5e+40", but not "Infinity", "NaN" or "0x1F". */
export const DECIMAL_SYNTAX = /^-?\d+(\.\d+)?([eE][+-]?\d{1,4})?$/

/** Decimal places of amounts, or "floating" for unrounded amounts. */
export type Decimals = 'floating' | 0 | 2 | 3 | 4

export type Rounding = 'half-up' | 'half-even' | 'down' | 'up'

const MODES: Readonly<Record<Rounding, DecimalClass.Rounding>> = {
  // 0.125 becomes 0.13, and -0.125 becomes -0.13.
  'half-up': DecimalClass.ROUND_HALF_UP,
  // 0.125 becomes 0.12, and 0.135 becomes 0.14.
  'half-even': DecimalClass.ROUND_HALF_EVEN,
  down: DecimalClass.ROUND_DOWN,
  up: DecimalClass.ROUND_UP,
}

export const roundTo = (value: Decimal, decimals: Decimals, rounding: Rounding): Decimal =>
  decimals === 'floating' ? value : value.toDecimalPlaces(decimals, MODES[rounding])

/** Zero is written without a sign. */
export const toText = (value: Decimal): DecimalText => (value.isZero() ? '0' : value.toString())

/** The message is shown in the display. */
export class CalculationError extends Error {}

/** Throws a `CalculationError` if the value is not finite. */
export const finite = (value: Decimal): Decimal => {
  if (value.isNaN()) throw new CalculationError('The result is not a real number')
  if (!value.isFinite()) throw new CalculationError('The result is too large')
  return value
}

export const divide = (dividend: Decimal, divisor: Decimal): Decimal => {
  if (divisor.isZero()) throw new CalculationError('Can’t divide by zero')
  return finite(dividend.div(divisor))
}
