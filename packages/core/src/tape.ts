/**
 * The lines of a calculation and their total.
 *
 * Only entered numbers are stored. Amounts are calculated from them. Correcting a
 * line updates everything below it.
 */

import {
  CalculationError,
  Decimal,
  divide,
  finite,
  roundTo,
  toText,
  type Decimals,
  type DecimalText,
  type Rounding,
} from './decimal.ts'

export type FactorOperator = 'multiply' | 'divide' | 'power'

export type Factor = {
  readonly operator: FactorOperator
  readonly value: DecimalText
  /** If true, the value is divided by 100. */
  readonly percent: boolean
}

export type Sign = 'add' | 'subtract'

export type Line =
  /**
   * Adds or subtracts the product of the factors. The first operator is always
   * `multiply`. A single percentage refers to the subtotal above the line.
   */
  | {
      readonly kind: 'amount'
      readonly sign: Sign
      readonly factors: readonly Factor[]
      readonly note: string
    }
  /** Applies the factors to the subtotal, as in "Total × 4". */
  | { readonly kind: 'scale'; readonly factors: readonly Factor[]; readonly note: string }
  /** Adds tax to the subtotal, or removes tax that it includes. */
  | {
      readonly kind: 'tax'
      readonly direction: 'add' | 'remove'
      readonly rate: DecimalText
      readonly note: string
    }

export type Tape = {
  readonly lines: readonly Line[]
  readonly decimals: Decimals
  readonly rounding: Rounding
}

export type Row = {
  readonly line: Line
  /** Difference from the previous subtotal. */
  readonly amount: DecimalText
  readonly subtotal: DecimalText
}

export type TapeResult =
  | { readonly ok: true; readonly rows: readonly Row[]; readonly total: DecimalText }
  | { readonly ok: false; readonly index: number; readonly message: string }

const HUNDRED = new Decimal(100)

/** Returns the value of a factor, such as 0.25 for "25%". */
export const factorValue = ({ value, percent }: Pick<Factor, 'value' | 'percent'>): Decimal =>
  percent ? new Decimal(value).div(HUNDRED) : new Decimal(value)

/**
 * Applies the factors to `start`, powers first.
 *
 * All divisors are multiplied and then divided once. 1 ÷ 3 × 3 is therefore exactly 1.
 */
const product = (start: Decimal, factors: readonly Factor[]): Decimal => {
  const terms = factors.reduce<readonly { readonly divides: boolean; readonly value: Decimal }[]>(
    (previous, factor) => {
      const value = factorValue(factor)
      const last = previous.at(-1)
      return factor.operator === 'power' && last
        ? [...previous.slice(0, -1), { ...last, value: raise(last.value, value) }]
        : [...previous, { divides: factor.operator === 'divide', value }]
    },
    [{ divides: false, value: start }],
  )
  const multiplied = (divides: boolean) =>
    terms
      .filter((term) => term.divides === divides)
      .reduce((accumulator, term) => finite(accumulator.times(term.value)), new Decimal(1))
  return divide(multiplied(false), multiplied(true))
}

const raise = (base: Decimal, exponent: Decimal): Decimal => {
  if (base.isZero() && exponent.isNegative() && !exponent.isZero())
    throw new CalculationError('Can’t divide by zero')
  return finite(base.pow(exponent))
}

/** Returns the unrounded change to the subtotal. */
const rawAmount = (line: Line, subtotal: Decimal, isFirst: boolean): Decimal => {
  switch (line.kind) {
    case 'amount': {
      const [first] = line.factors
      const isShare = line.factors.length === 1 && first?.percent === true && !isFirst
      const value = isShare
        ? subtotal.times(factorValue(first))
        : product(new Decimal(1), line.factors)
      return line.sign === 'add' ? value : value.negated()
    }
    case 'scale':
      return product(subtotal, line.factors)
    case 'tax': {
      const rate = new Decimal(line.rate).div(HUNDRED)
      return line.direction === 'add'
        ? subtotal.times(rate)
        : divide(subtotal, rate.plus(1)).minus(subtotal)
    }
  }
}

/**
 * Calculates every amount and the total.
 *
 * Amounts are rounded before they are added. The total therefore equals the sum of the
 * printed amounts.
 */
export const calculate = ({ lines, decimals, rounding }: Tape): TapeResult => {
  const rows: Row[] = []
  let subtotal = new Decimal(0)
  for (const [index, line] of lines.entries()) {
    try {
      const rounded = roundTo(finite(rawAmount(line, subtotal, index === 0)), decimals, rounding)
      const next = line.kind === 'scale' ? rounded : finite(subtotal.plus(rounded))
      const amount = line.kind === 'scale' ? next.minus(subtotal) : rounded
      rows.push({ line, amount: toText(amount), subtotal: toText(next) })
      subtotal = next
    } catch (error) {
      if (error instanceof CalculationError) return { ok: false, index, message: error.message }
      throw error
    }
  }
  return { ok: true, rows, total: toText(subtotal) }
}

/** Returns "0" if the tape cannot be calculated. */
export const totalOf = (tape: Tape): DecimalText => {
  const result = calculate(tape)
  return result.ok ? result.total : '0'
}
