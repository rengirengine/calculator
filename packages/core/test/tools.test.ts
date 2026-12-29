import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  Decimal,
  depreciation,
  installments,
  MACRS,
  margin,
  salesTax,
  scheduleCsv,
  type DepreciationMethod,
  type Outcome,
} from '../src/index.ts'

const valueOf = <Value>(outcome: Outcome<Value>): Value => {
  if (!outcome.ok) throw new Error(outcome.message)
  return outcome.value
}

const sum = (values: readonly string[]) =>
  values.reduce((total, value) => total.plus(value), new Decimal(0)).toString()

describe('sales tax', () => {
  test('is added to a net amount or extracted from a gross amount', () => {
    expect(valueOf(salesTax({ amount: '100', rate: '8.25', included: false }))).toEqual({
      net: '100',
      tax: '8.25',
      gross: '108.25',
    })
    expect(valueOf(salesTax({ amount: '119.99', rate: '20', included: true }))).toEqual({
      net: '99.99',
      tax: '20',
      gross: '119.99',
    })
  })

  test('rejects negative rates', () => {
    expect(salesTax({ amount: '1', rate: '-1', included: false }).ok).toBe(false)
  })
})

describe('margin', () => {
  test.each([
    ['price', '125'],
    ['margin', '20'],
    ['markup', '25'],
  ] as const)('is calculated from the %s', (basis, value) => {
    expect(valueOf(margin({ cost: '100', basis, value }))).toEqual({
      price: '125',
      profit: '25',
      margin: '20',
      markup: '25',
    })
  })

  test('rejects margins of 100 percent', () => {
    expect(margin({ cost: '100', basis: 'margin', value: '100' })).toEqual({
      ok: false,
      message: 'Margin must be below 100%',
    })
  })

  test('is undefined for a price of 0 and a cost of 0', () => {
    const result = valueOf(margin({ cost: '0', basis: 'price', value: '0' }))
    expect([result.margin, result.markup]).toEqual([null, null])
  })
})

describe('installments', () => {
  test('are one cent higher at the start if the amount cannot be split equally', () => {
    const rows = valueOf(installments({ amount: '200', months: '3' }))
    expect(rows).toEqual([
      { month: 1, payment: '66.67', remaining: '133.33' },
      { month: 2, payment: '66.67', remaining: '66.66' },
      { month: 3, payment: '66.66', remaining: '0' },
    ])
  })

  test('add up to the amount and differ by at most one cent', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000_000 }),
        fc.integer({ min: 1, max: 600 }),
        (amountInCents, months) => {
          const amount = new Decimal(amountInCents).div(100).toString()
          const rows = valueOf(installments({ amount, months: String(months) }))
          const payments = rows.map((row) => row.payment)
          expect(rows).toHaveLength(months)
          expect(sum(payments)).toBe(amount)
          expect(rows.at(-1)?.remaining).toBe('0')
          expect(
            new Decimal(payments[0] ?? 0).minus(payments.at(-1) ?? 0).toNumber(),
          ).toBeLessThanOrEqual(0.01)
        },
      ),
      { numRuns: 150 },
    )
  })

  test.each([
    [{ amount: '0', months: '12' }],
    [{ amount: '100', months: '0' }],
    [{ amount: '100', months: '1.5' }],
    [{ amount: '100', months: '601' }],
  ])('rejects %o', (input) => {
    expect(installments(input).ok).toBe(false)
  })
})

describe('depreciation', () => {
  const expenses = (method: DepreciationMethod, salvage = '1000', years = '5') =>
    valueOf(depreciation({ method, cost: '10000', salvage, years })).map((row) => row.expense)

  test('straight line', () => {
    expect(expenses('straight-line')).toEqual(['1800', '1800', '1800', '1800', '1800'])
  })

  test('sum of the years’ digits', () => {
    expect(expenses('sum-of-years')).toEqual(['3000', '2400', '1800', '1200', '600'])
  })

  test('double declining balance ends at the salvage value', () => {
    expect(expenses('declining-balance')).toEqual(['4000', '2400', '1440', '864', '296'])
  })

  test('MACRS uses the percentages of the IRS and ignores the salvage value', () => {
    expect(expenses('macrs')).toEqual(['2000', '3200', '1920', '1152', '1152', '576'])
  })

  test.each(Object.entries(MACRS))(
    'the MACRS table for %s years adds up to 100',
    (years, rates) => {
      expect(sum(rates)).toBe('100')
      expect(rates).toHaveLength(Number(years) + 1)
    },
  )

  test('adds up to the depreciable amount for all methods', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom<DepreciationMethod>('straight-line', 'declining-balance', 'sum-of-years'),
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: 1, max: 50 }),
        (method, cost, share, years) => {
          const total = new Decimal(cost).div(100)
          const salvage = total.times(share).div(100).toDecimalPlaces(2)
          const rows = valueOf(
            depreciation({
              method,
              cost: total.toString(),
              salvage: salvage.toString(),
              years: String(years),
            }),
          )
          expect(rows.at(-1)?.bookValue).toBe(salvage.toString())
          expect(rows.every((row) => !new Decimal(row.expense).isNegative())).toBe(true)
        },
      ),
      { numRuns: 300 },
    )
  })

  test('rejects lives that MACRS does not define and salvage values above the cost', () => {
    expect(depreciation({ method: 'macrs', cost: '1', salvage: '0', years: '4' }).ok).toBe(false)
    expect(depreciation({ method: 'straight-line', cost: '1', salvage: '2', years: '4' }).ok).toBe(
      false,
    )
  })
})

test('schedules are exported as CSV', () => {
  expect(scheduleCsv(['Year', 'Expense'], [[1, '20.5']])).toBe('Year,Expense\r\n1,20.5\r\n')
})
