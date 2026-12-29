/** Calculations of the Tools screen. Money is rounded half up to cents. */

import {
  CalculationError,
  Decimal,
  divide,
  finite,
  roundTo,
  toText,
  type DecimalText,
} from './decimal.ts'

export type Outcome<Value> =
  { readonly ok: true; readonly value: Value } | { readonly ok: false; readonly message: string }

const attempt = <Value>(calculation: () => Value): Outcome<Value> => {
  try {
    return { ok: true, value: calculation() }
  } catch (error) {
    if (error instanceof CalculationError) return { ok: false, message: error.message }
    throw error
  }
}

const requireThat = (condition: boolean, message: string): void => {
  if (!condition) throw new CalculationError(message)
}

const cents = (value: Decimal): Decimal => roundTo(finite(value), 2, 'half-up')

export type TaxResult = {
  readonly net: DecimalText
  readonly tax: DecimalText
  readonly gross: DecimalText
}

/** Splits an amount into net, tax and gross. `included` means that the amount is the gross. */
export const salesTax = (input: {
  readonly amount: DecimalText
  readonly rate: DecimalText
  readonly included: boolean
}): Outcome<TaxResult> =>
  attempt(() => {
    const amount = cents(new Decimal(input.amount))
    const rate = new Decimal(input.rate).div(100)
    requireThat(!rate.isNegative(), 'Enter a tax rate of 0 or more')
    // With the difference, net plus tax is always gross.
    const net = input.included ? cents(divide(amount, rate.plus(1))) : amount
    const gross = input.included ? amount : cents(amount.times(rate.plus(1)))
    return { net: toText(net), tax: toText(gross.minus(net)), gross: toText(gross) }
  })

export type MarginBasis = 'price' | 'margin' | 'markup'

export type MarginResult = {
  readonly price: DecimalText
  readonly profit: DecimalText
  /** Percentage of the price, or null if the price is 0. */
  readonly margin: DecimalText | null
  /** Percentage of the cost, or null if the cost is 0. */
  readonly markup: DecimalText | null
}

export const margin = (input: {
  readonly cost: DecimalText
  readonly basis: MarginBasis
  readonly value: DecimalText
}): Outcome<MarginResult> =>
  attempt(() => {
    const cost = cents(new Decimal(input.cost))
    const value = new Decimal(input.value)
    const share = value.div(100)
    requireThat(!cost.isNegative(), 'Enter a cost of 0 or more')
    requireThat(input.basis !== 'margin' || share.lt(1), 'Margin must be below 100%')
    const price = cents(
      input.basis === 'price'
        ? value
        : input.basis === 'markup'
          ? cost.times(share.plus(1))
          : divide(cost, new Decimal(1).minus(share)),
    )
    const profit = price.minus(cost)
    const percentOf = (base: Decimal) =>
      base.isZero() ? null : toText(cents(profit.div(base).times(100)))
    return {
      price: toText(price),
      profit: toText(profit),
      margin: percentOf(price),
      markup: percentOf(cost),
    }
  })

export type Installment = {
  readonly month: number
  readonly payment: DecimalText
  /** Amount that is still open after this payment. */
  readonly remaining: DecimalText
}

const MAX_MONTHS = 600

/**
 * Splits an amount into monthly payments. If it cannot be split equally, the first
 * payments are one cent higher than the others.
 */
export const installments = (input: {
  readonly amount: DecimalText
  readonly months: DecimalText
}): Outcome<readonly Installment[]> =>
  attempt(() => {
    const amount = cents(new Decimal(input.amount))
    const months = Number(input.months)
    requireThat(amount.gt(0), 'Enter an amount above 0')
    requireThat(
      Number.isInteger(months) && months >= 1 && months <= MAX_MONTHS,
      `Enter 1 to ${String(MAX_MONTHS)} months`,
    )
    const lower = roundTo(amount.div(months), 2, 'down')
    const higherPayments = amount.minus(lower.times(months)).times(100).toNumber()
    const rows: Installment[] = []
    let remaining = amount
    for (let month = 1; month <= months; month += 1) {
      const payment = month <= higherPayments ? lower.plus('0.01') : lower
      remaining = remaining.minus(payment)
      rows.push({ month, payment: toText(payment), remaining: toText(remaining) })
    }
    return rows
  })

export type DepreciationMethod = 'straight-line' | 'declining-balance' | 'sum-of-years' | 'macrs'

export type DepreciationYear = {
  readonly year: number
  readonly expense: DecimalText
  readonly accumulated: DecimalText
  readonly bookValue: DecimalText
}

/**
 * Yearly percentages for GDS with the half-year convention, from IRS Publication 946,
 * Table A-1.
 */
export const MACRS: Readonly<Record<string, readonly string[]>> = {
  '3': ['33.33', '44.45', '14.81', '7.41'],
  '5': ['20.00', '32.00', '19.20', '11.52', '11.52', '5.76'],
  '7': ['14.29', '24.49', '17.49', '12.49', '8.93', '8.92', '8.93', '4.46'],
  '10': [
    '10.00',
    '18.00',
    '14.40',
    '11.52',
    '9.22',
    '7.37',
    '6.55',
    '6.55',
    '6.56',
    '6.55',
    '3.28',
  ],
  '15': [
    ...['5.00', '9.50', '8.55', '7.70', '6.93', '6.23', '5.90', '5.90'],
    ...['5.91', '5.90', '5.91', '5.90', '5.91', '5.90', '5.91', '2.95'],
  ],
  '20': [
    ...['3.750', '7.219', '6.677', '6.177', '5.713', '5.285', '4.888', '4.522', '4.462', '4.461'],
    ...['4.462', '4.461', '4.462', '4.461', '4.462', '4.461', '4.462', '4.461', '4.462', '4.461'],
    '2.231',
  ],
}

const MAX_YEARS = 50

/**
 * Depreciation per year. Year 1 is a full year, except for MACRS, which also ignores
 * the salvage value.
 */
export const depreciation = (input: {
  readonly method: DepreciationMethod
  readonly cost: DecimalText
  readonly salvage: DecimalText
  readonly years: DecimalText
}): Outcome<readonly DepreciationYear[]> =>
  attempt(() => {
    const cost = cents(new Decimal(input.cost))
    const salvage = input.method === 'macrs' ? new Decimal(0) : cents(new Decimal(input.salvage))
    const years = Number(input.years)
    requireThat(cost.gt(0), 'Enter a cost above 0')
    requireThat(
      !salvage.isNegative() && salvage.lte(cost),
      'Salvage value must be between 0 and the cost',
    )
    requireThat(
      Number.isInteger(years) && years >= 1 && years <= MAX_YEARS,
      `Enter a useful life of 1 to ${String(MAX_YEARS)} years`,
    )
    const table = MACRS[input.years]
    requireThat(
      input.method !== 'macrs' || table !== undefined,
      'For MACRS, enter 3, 5, 7, 10, 15 or 20 years',
    )
    const base = cost.minus(salvage)
    const count = input.method === 'macrs' && table ? table.length : years
    const yearlyExpense = (year: number, bookValue: Decimal): Decimal => {
      switch (input.method) {
        case 'straight-line':
          return base.div(years)
        case 'sum-of-years':
          return base.times(years - year + 1).div((years * (years + 1)) / 2)
        case 'declining-balance':
          // Switches to straight line in the first year in which that expense is
          // larger.
          return Decimal.max(
            bookValue.times(2).div(years),
            bookValue.minus(salvage).div(years - year + 1),
          )
        case 'macrs':
          return cost.times(table?.[year - 1] ?? '0').div(100)
      }
    }
    const rows: DepreciationYear[] = []
    let bookValue = cost
    for (let year = 1; year <= count; year += 1) {
      const remaining = bookValue.minus(salvage)
      // The last year absorbs the rounding differences.
      const expense =
        year === count ? remaining : Decimal.min(cents(yearlyExpense(year, bookValue)), remaining)
      bookValue = bookValue.minus(expense)
      rows.push({
        year,
        expense: toText(expense),
        accumulated: toText(cost.minus(bookValue)),
        bookValue: toText(bookValue),
      })
    }
    return rows
  })

export const scheduleCsv = (
  header: readonly string[],
  rows: readonly (readonly (string | number)[])[],
): string => [header, ...rows].map((row) => row.join(',')).join('\r\n') + '\r\n'
