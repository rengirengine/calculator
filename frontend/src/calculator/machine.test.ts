import { describe, expect, test } from 'vitest'
import { caption, expression, readout } from './format'
import { initial, press, settle } from './machine'
import { keys, requested, run, settleAll } from './testing'

/** Returns the displayed number after the keys of `script`, with every calculation settled. */
const shows = (script: string): string => readout(run(script))

/** Returns the state after the keys of `script`, without settling any calculation. */
const unsettled = (script: string) => keys(script).reduce(press, initial)

describe('typing a number', () => {
  test.each([
    ['', '0'],
    ['7', '7'],
    ['007', '7'],
    ['1234567', '1,234,567'],
    ['.5', '0.5'],
    ['1..5', '1.5'],
    ['12.', '12.'],
    ['12.50', '12.50'],
    ['12345678901234567', '1,234,567,890,123,456'],
  ])('"%s" displays %s', (script, expected) => {
    expect(shows(script)).toBe(expected)
  })

  test.each([
    ['12 ⌫', '1'],
    ['1 ⌫', '0'],
    ['1.5 ⌫⌫', '1'],
    ['⌫', '0'],
    ['5 ±', '−5'],
    ['5 ±±', '5'],
    ['± 5', '−5'],
    ['±', '−0'],
    ['5 ± ⌫', '0'],
  ])('"%s" displays %s', (script, expected) => {
    expect(shows(script)).toBe(expected)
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
    ['50 %', '0.5'],
  ])('"%s" displays %s', (script, expected) => {
    expect(shows(script)).toBe(expected)
  })

  test.each([
    ['operations are evaluated in the order they are entered', '2 + 3 × 4 =', '20'],
    ['an operator pressed right after another replaces it', '2 + × 3 =', '6'],
    ['an operator pressed first uses 0 as the first operand', '+ 5 =', '5'],
    ['equals without an operator does nothing', '5 =', '5'],
    ['equals without a second operand does nothing', '5 + =', '5'],
    ['a result is the first operand of the next operation', '2 + 3 = × 4 =', '20'],
    ['a digit after a result starts a new number', '2 + 3 = 7 + 1 =', '8'],
    ['square root applies to the second operand only', '16 + 9 √ =', '19'],
    ['square root uses the first operand when no second is entered', '9 + √ =', '12'],
    ['change sign pressed before the digits produces a negative number', '5 × ± 3 =', '−15'],
    ['after +, percent is calculated from the first operand', '200 + 10 % =', '220'],
    ['after −, percent is calculated from the first operand', '200 − 10 % =', '180'],
    ['after ×, percent divides the second operand by 100', '200 × 10 % =', '20'],
    ['clear resets the display to 0', '2 + 3 C', '0'],
  ])('%s: "%s" displays %s', (_, script, expected) => {
    expect(shows(script)).toBe(expected)
  })

  test('requests the operation name and operands that the API expects', () => {
    expect(requested(unsettled('1.5 × 4 ='))).toEqual({
      operation: 'multiply',
      operands: ['1.5', '4'],
    })
    expect(requested(unsettled('2. √'))).toEqual({ operation: 'sqrt', operands: ['2'] })
    expect(requested(unsettled('200 + 10 %'))).toEqual({
      operation: 'percentage',
      operands: ['10', '200'],
    })
    expect(requested(unsettled('50 %'))).toEqual({ operation: 'percentage', operands: ['50', '1'] })
  })
})

describe('caption', () => {
  test.each([
    ['', ''],
    ['12', ''],
    ['12 ×', '12 ×'],
    ['12 × 4', '12 ×'],
    ['12 × 4 =', '12 × 4 ='],
    ['12 × 4 + ', '48 +'],
    ['9 √', '√9 ='],
    ['50 %', '50% ='],
    ['200 + 10 %', '200 +'],
    ['2 + 3 = ±', ''],
  ])('after "%s" is "%s"', (script, expected) => {
    expect(caption(run(script))).toBe(expected)
  })
})

describe('history', () => {
  test('lists completed calculations, newest first', () => {
    const { history } = run('2 + 3 × 4 = 9 √')
    expect(history.map((line) => `${expression(line.calculation)} = ${line.result}`)).toEqual([
      '√9 = 3',
      '5 × 4 = 20',
      '2 + 3 = 5',
    ])
  })

  test('is kept when clear is pressed', () => {
    expect(run('2 + 3 = C').history).toHaveLength(1)
  })

  test('keeps only the 50 newest calculations', () => {
    const { history } = run('1 + 1 ='.repeat(60))
    expect(history).toHaveLength(50)
  })

  test('recalling an item displays its result and its calculation', () => {
    const [line] = run('12 × 4 =').history
    if (!line) throw new Error('expected one history item')
    const recalled = press(run('7 +'), { kind: 'recall', line })
    expect(readout(recalled)).toBe('48')
    expect(readout(run('=', recalled))).toBe('55')
    expect(caption(press(initial, { kind: 'recall', line }))).toBe('12 × 4 =')
  })
})

describe('a failed calculation', () => {
  const failed = run('8 ÷ 0 =')

  test('sets the error message and changes nothing else', () => {
    expect(failed.error).toBe('Can’t divide by zero')
    expect(failed.pending).toBeNull()
    expect(failed.history).toEqual([])
    expect([caption(failed), readout(failed)]).toEqual(['8 ÷', '0'])
  })

  test('can be retried after the second operand is corrected', () => {
    const corrected = run('⌫ 2 =', failed)
    expect(corrected.error).toBeNull()
    expect(readout(corrected)).toBe('4')
  })

  test('has its error message cleared by the next key', () => {
    expect(run('1', failed).error).toBeNull()
  })
})

describe('while a calculation is pending', () => {
  test('keys are queued and the display does not change', () => {
    const waiting = unsettled('2 + 3 × 4 =')
    expect(requested(waiting)).toEqual({ operation: 'add', operands: ['2', '3'] })
    expect(waiting.pending?.queue).toEqual(keys('× 4 ='))
    expect(readout(waiting)).toBe('3')
  })

  test('queued keys are applied when the result arrives', () => {
    const waiting = unsettled('2 + 3 × 4 =')
    const next = settle(waiting, requested(waiting), { ok: true, value: '5' })
    expect(requested(next)).toEqual({ operation: 'multiply', operands: ['5', '4'] })
    expect(readout(settleAll(next))).toBe('20')
  })

  test('queued keys are discarded when the calculation fails', () => {
    const waiting = unsettled('8 ÷ 0 = 5 + 1')
    const failed = settle(waiting, requested(waiting), { ok: false, error: 'Can’t divide by zero' })
    expect(failed).toEqual({ ...unsettled('8 ÷ 0'), error: 'Can’t divide by zero' })
  })

  test('clear applies immediately and the late result is ignored', () => {
    const waiting = unsettled('2 + 3 =')
    const cleared = press(waiting, { kind: 'clear' })
    expect(cleared).toEqual(initial)
    expect(settle(cleared, requested(waiting), { ok: true, value: '5' })).toBe(cleared)
  })

  test('the result of a calculation that is not the pending one is ignored', () => {
    const waiting = unsettled('2 + 3 =')
    const copy = { ...requested(waiting) }
    expect(settle(waiting, copy, { ok: true, value: '5' })).toBe(waiting)
  })
})
