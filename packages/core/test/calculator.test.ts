import * as fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  calculate,
  caption,
  Decimal,
  hasUnsavedChanges,
  initialState,
  insertLine,
  open,
  readout,
  removeLine,
  replaceLine,
  setRounding,
  startNew,
  tapeSchema,
  totalOf,
  type CalculatorSettings,
  type NumberFormat,
} from '../src/index.ts'
import { cents, run, settings } from './keys.ts'

const format: NumberFormat = { separators: 'comma-point', parentheses: false }

const shows = (script: string, options: CalculatorSettings = settings): string =>
  readout(run(script, options), options.addMode, format)

describe('entering a number', () => {
  test.each([
    ['', '0'],
    ['007', '7'],
    ['1234567', '1,234,567'],
    ['.5', '0.5'],
    ['1..5', '1.5'],
    ['12.', '12.'],
    ['12.50', '12.50'],
    ['12345678901234567', '1,234,567,890,123,456'],
    ['12 ⌫', '1'],
    ['1 ⌫', '0'],
    ['5 ±', '−5'],
    ['± 5', '−5'],
    ['5 ± ±', '5'],
    ['5 %', '5%'],
    ['5 % ⌫', '5'],
  ])('"%s" displays %s', (script, expected) => {
    expect(shows(script)).toBe(expected)
  })

  test('the 00 key enters two digits', () => {
    const state = run('5')
    expect(readout(run('00', settings, state), false, format)).toBe('500')
  })
})

describe('calculations', () => {
  test.each([
    ['2 + 3 =', '5'],
    ['9 − 4 =', '5'],
    ['6 × 7 =', '42'],
    ['8 ÷ 2 =', '4'],
    ['2 ^ 10 =', '1,024'],
    ['9 √', '3'],
    ['0.1 + 0.2 =', '0.3'],
    ['1 ÷ 3 × 3 =', '1'],
    ['2 + 3 × 4 =', '14'],
    ['2 × 3 ^ 2 =', '18'],
    ['2 + 3 = × 4 =', '20'],
    ['2 + 3 = + 4 =', '9'],
    ['2 + 3 = 7 + 1 =', '8'],
    ['+ 5 =', '5'],
    ['− 5 =', '−5'],
    ['5 =', '5'],
    ['5 + =', '5'],
    ['5 + − 3 =', '2'],
    ['2 × ÷ 4 =', '0.5'],
    ['16 + 9 √ =', '19'],
    ['5 × ± 3 =', '−15'],
    ['200 + 10 % =', '220'],
    ['200 − 10 % =', '180'],
    ['200 × 10 % =', '20'],
    ['50 % =', '0.5'],
    ['2 + 3 = % =', '0.05'],
    ['2 + 3 = ± =', '−5'],
    ['9 + 7 = √ =', '4'],
    ['× 5 =', '0'],
    ['2 ^ 64 =', '1.84467440737E19'],
    ['1 ÷ 30 =', '0.0333333333333333'],
    ['25 % × √', '0.5'],
  ])('"%s" displays %s', (script, expected) => {
    expect(shows(script)).toBe(expected)
  })

  test('the first clear removes the entry and the second one starts a new tape', () => {
    expect(shows('2 + 3 C')).toBe('2')
    expect(shows('2 + 3 C C')).toBe('0')
    expect(run('2 + 3 C C').recent).toHaveLength(1)
  })

  test.each([
    ['8 ÷ 0 =', 'Can’t divide by zero'],
    ['0 ^ ± 1 =', 'Can’t divide by zero'],
    ['4 ± √', 'The result is not a real number'],
    ['10 ^ 9999 =', 'The result is too large'],
  ])('"%s" reports "%s" and keeps the entry', (script, message) => {
    const state = run(script)
    expect(state.error).toBe(message)
    expect(state.draft.entry).not.toBeNull()
  })

  test('a line and a tape have a maximum length that can be saved', () => {
    const long = run(`${'2 × '.repeat(30)} 1 =`)
    expect(long.error).toBeNull()
    expect(tapeSchema.safeParse(long.tape).success).toBe(true)
    expect(run('2 × '.repeat(30)).error).toBe('The line is full (20 numbers)')
    const one = run('1 =')
    const lines = Array.from({ length: 999 }, () => one.tape.lines).flat()
    const tall = run('+ 1 + 1 +', settings, { ...one, tape: { ...one.tape, lines } })
    expect(tall.tape.lines).toHaveLength(1000)
    expect(tall.error).toBe('The tape is full (1000 lines)')
  })

  test('an operand can be corrected after an error', () => {
    const state = run('⌫ 2 =', settings, run('8 ÷ 0 ='))
    expect(state.error).toBeNull()
    expect(totalOf(state.tape)).toBe('4')
  })
})

describe('accountant keys', () => {
  test('the add mode inserts decimals into added amounts, but not into factors', () => {
    const addMode = { ...cents, addMode: true }
    expect(shows('1234', addMode)).toBe('12.34')
    expect(shows('5', addMode)).toBe('0.05')
    expect(shows('1234 + 500 =', addMode)).toBe('17.34')
    expect(shows('3 × 1999 =', addMode)).toBe('5,997.00')
    expect(shows('12.5 + 100 =', addMode)).toBe('13.50')
    expect(shows('100 + 10 % =', addMode)).toBe('1.10')
  })

  test('tax is added to the total and removed from the total', () => {
    expect(shows('100 TAX+', cents)).toBe('120.00')
    expect(shows('120 TAX−', cents)).toBe('100.00')
    expect(shows('100 TAX+ + 5 =', cents)).toBe('125.00')
  })

  test('the memory accumulates the totals of several tapes', () => {
    const state = run('10 × 2 M+ 5 + 1 M+ 6 M− MR', cents)
    expect(state.memory).toBe('20')
    expect(readout(state, false, format)).toBe('20')
    expect(run('MC', cents, state).memory).toBeNull()
  })

  test('the memory keeps its number if the new one is too large', () => {
    const state = run('9 × 10 ^ 6144 M+ M+')
    expect(state.error).toBe('The result is too large')
    expect(state.memory).toBe('9e+6144')
  })

  test('amounts are rounded before they are added', () => {
    const state = run('10 ÷ 3 + 10 ÷ 3 + 10 ÷ 3 =', cents)
    const result = calculate(state.tape)
    expect(result.ok && result.rows.map((row) => row.amount)).toEqual(['3.33', '3.33', '3.33'])
    expect(totalOf(state.tape)).toBe('9.99')
  })

  test.each([
    ['half-up', '0.13', '-0.13'],
    ['half-even', '0.12', '-0.12'],
    ['down', '0.12', '-0.12'],
    ['up', '0.13', '-0.13'],
  ] as const)('rounding %s of 0.125 results in %s', (rounding, positive, negative) => {
    const options = { ...cents, rounding }
    expect(totalOf(run('0.125 =', options).tape)).toBe(positive)
    expect(totalOf(run('0.125 ± =', options).tape)).toBe(negative)
  })
})

describe('editing the tape', () => {
  const state = run('100 + 50 + 10 % =', cents)

  test('replacing a line recalculates the lines below it', () => {
    expect(totalOf(state.tape)).toBe('165')
    const edited = replaceLine(state, 0, {
      kind: 'amount',
      sign: 'add',
      factors: [{ operator: 'multiply', value: '200', percent: false }],
      note: 'Rent',
    })
    expect(totalOf(edited.tape)).toBe('275')
  })

  test('removing a line recalculates the total', () => {
    expect(totalOf(removeLine(state, 1).tape)).toBe('110')
  })

  test('an edit that cannot be calculated leaves the tape unchanged', () => {
    const failed = replaceLine(state, 1, {
      kind: 'amount',
      sign: 'add',
      factors: [
        { operator: 'multiply', value: '1', percent: false },
        { operator: 'divide', value: '0', percent: false },
      ],
      note: '',
    })
    expect(failed.tape).toBe(state.tape)
    expect(failed.error).toBe('Line 2: Can’t divide by zero')
  })

  test('a line can be inserted after an unfinished entry', () => {
    const line = { ...state.tape.lines[0]! }
    expect(totalOf(insertLine(run('5', cents), line, cents).tape)).toBe('105')
  })

  test('the decimals of a tape can be changed', () => {
    const thirds = run('10 ÷ 3 =', cents)
    expect(totalOf(setRounding(thirds, { decimals: 0, rounding: 'up' }).tape)).toBe('4')
  })
})

describe('starting and opening tapes', () => {
  test('a tape with unsaved changes is added to the recent tapes', () => {
    expect(startNew(run('5 + 5 ='), settings).recent).toHaveLength(1)
    expect(startNew(initialState(settings), settings).recent).toHaveLength(0)
  })

  test('an unchanged saved calculation is not added to the recent tapes', () => {
    const { tape } = run('5 + 5 =')
    const document = { id: 'a', name: 'Sum', client: '', saved: tape }
    const opened = open(initialState(settings), settings, tape, document)
    expect(hasUnsavedChanges(opened)).toBe(false)
    expect(readout(opened, false, format)).toBe('10')
    expect(startNew(opened, settings).recent).toHaveLength(0)
    const changed = run('+ 1 =', settings, opened)
    expect(hasUnsavedChanges(changed)).toBe(true)
    expect(startNew(changed, settings).recent[0]?.name).toBe('Sum')
  })
})

describe('caption', () => {
  test.each([
    ['', ''],
    ['12', ''],
    ['12 ×', '12 ×'],
    ['12 × 4', '12 ×'],
    ['12 × 4 =', '12 × 4 ='],
    ['12 × 4 +', '12 × 4 +'],
    ['12 × 4 + 3 ×', '12 × 4 + 3 ×'],
    ['12 + 3 = × 2 =', '12 + 3 × 2 ='],
    ['200 + 10 % =', '200 + 10% ='],
    ['100 TAX+', '100 + tax ='],
    ['1 + 2 + 3 + 4 + 5 + 6 =', '… + 3 + 4 + 5 + 6 ='],
    ['− 5', '−'],
    ['3 × 89.90 =', '3 × 89.90 ='],
    ['3 × 5. =', '3 × 5 ='],
  ])('after "%s" is "%s"', (script, expected) => {
    expect(caption(run(script), format)).toBe(expected)
  })
})

describe('properties', () => {
  const words = fc.constantFrom(
    ...['0', '1', '7', '25', '999', '1.005', '+', '−', '×', '÷', '^', '=', '%', '±', '√', '⌫', 'C'],
    ...['TAX+', 'TAX−', 'M+', 'M−', 'MR', 'MC'],
  )
  const scripts = fc.array(words, { maxLength: 40 }).map((list) => list.join(' '))
  const options = fc.record({
    decimals: fc.constantFrom('floating' as const, 0 as const, 2 as const, 4 as const),
    rounding: fc.constantFrom('half-up' as const, 'half-even' as const, 'down' as const),
    taxRate: fc.constantFrom('0', '8.25', '20'),
    addMode: fc.boolean(),
  })

  test('the total is the sum of the amounts, and the tape can be saved', async () => {
    await fc.assert(
      fc.property(scripts, options, (script, chosen) => {
        const { tape } = run(script, chosen)
        const result = calculate(tape)
        if (!result.ok) throw new Error(result.message)
        expect(tapeSchema.parse(tape)).toEqual(tape)
        if (chosen.decimals === 'floating') return
        // Sums above 34 digits are rounded.
        if (result.rows.some((row) => new Decimal(row.subtotal).abs().gt('1e20'))) return
        const sum = result.rows.reduce((total, row) => total.plus(row.amount), new Decimal(0))
        expect(sum.toString()).toBe(new Decimal(result.total).toString())
      }),
      { numRuns: 1000 },
    )
  })
})
