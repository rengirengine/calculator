import { describe, expect, test } from 'vitest'
import {
  formatAmount,
  editNumber,
  formatNumber,
  parseNumber,
  toCsv,
  toHtml,
  toPlainText,
  type NumberFormat,
  type Separators,
  type Tape,
} from '../src/index.ts'
import { cents, run } from './keys.ts'

const format = (separators: Separators, parentheses = false): NumberFormat => ({
  separators,
  parentheses,
})

describe('separators', () => {
  test.each([
    ['comma-point', '1,234,567.89'],
    ['point-comma', '1.234.567,89'],
    ['space-comma', '1\u00a0234\u00a0567,89'],
    ['apostrophe-point', '1’234’567.89'],
    ['indian', '12,34,567.89'],
  ] as const)('%s formats 1234567.89 as %s', (separators, expected) => {
    expect(formatNumber('1234567.89', format(separators))).toBe(expected)
  })
})

describe('amounts', () => {
  test('have a fixed number of decimals', () => {
    expect(formatAmount('1234.5', 2, format('comma-point'))).toBe('1,234.50')
    expect(formatAmount('1234.5', 'floating', format('comma-point'))).toBe('1,234.5')
    expect(formatAmount('0', 2, format('comma-point'))).toBe('0.00')
  })

  test('can be written in parentheses when they are negative', () => {
    expect(formatAmount('-1234.5', 2, format('comma-point'))).toBe('−1,234.50')
    expect(formatAmount('-1234.5', 2, format('comma-point', true))).toBe('(1,234.50)')
  })

  test('keep all digits up to 16 and are written in scientific notation above', () => {
    expect(formatNumber('9999999999999999', format('comma-point'))).toBe('9,999,999,999,999,999')
    expect(formatNumber('1e+40', format('comma-point'))).toBe('1E40')
    expect(formatNumber('-1.5e-30', format('point-comma'))).toBe('−1,5E−30')
    expect(formatNumber('0.000012345678901234', format('comma-point'))).toBe('0.0000123456789012')
    expect(formatNumber('0.0000012345678901234', format('comma-point'))).toBe('1.23456789012E−6')
  })
})

describe('parsing the text of an input', () => {
  test.each([
    ['comma-point', '1,234.5', '1234.5'],
    ['comma-point', '1234', '1234'],
    ['comma-point', '.5', '0.5'],
    ['comma-point', '12.', '12'],
    ['comma-point', '−5', '-5'],
    ['comma-point', '1,5', '1.5'],
    ['comma-point', '12,34,567', '1234567'],
    ['comma-point', '1.234.567', '1234567'],
    ['point-comma', '1,234,567', '1234567'],
    ['point-comma', '1.234,5', '1234.5'],
    ['point-comma', '1.500', '1500'],
    ['point-comma', '1.5', '1.5'],
    ['point-comma', '1234,50', '1234.5'],
    ['space-comma', '1 234 567,89', '1234567.89'],
    ['apostrophe-point', '1’234.5', '1234.5'],
    ['comma-point', '', null],
    ['comma-point', '-', null],
    ['comma-point', '1.2.3', null],
    ['comma-point', '1e5', null],
    ['comma-point', '12a', null],
    ['point-comma', '1,2,3', null],
  ] as const)('in the format %s, "%s" is %s', (separators, text, expected) => {
    expect(parseNumber(text, format(separators))).toBe(expected)
  })

  test('accepts the numbers that the inputs contain', () => {
    expect(editNumber('1234.5', format('point-comma'))).toBe('1234,5')
    const root = '1.414213562373095048801688724209698'
    expect(parseNumber(editNumber(root, format('point-comma')), format('point-comma'))).toBe(root)
  })
})

describe('exports', () => {
  const { lines, ...rest } = run('3 × 1250.5 − 10 % TAX+', cents).tape
  const tape: Tape = {
    ...rest,
    lines: lines.map((line, index) => (index === 0 ? { ...line, note: '=SUM("a")' } : line)),
  }
  const printable = { name: 'Invoice <7>', client: 'Kaya & Co', tape }

  test('CSV has plain numbers and does not contain formulas', () => {
    expect(toCsv(printable).split('\r\n')).toEqual([
      'Line,Note,Calculation,Amount,Subtotal',
      '1,"\'=SUM(""a"")","3 × 1,250.5",3751.50,3751.50',
      '2,"","10%",-375.15,3376.35',
      '3,"","Tax 20%",675.27,4051.62',
      ',"Total",,4051.62,4051.62',
      '',
    ])
  })

  test('plain text is aligned to the right', () => {
    expect(toPlainText(printable, format('comma-point')).split('\n')).toEqual([
      'Invoice <7>',
      'Kaya & Co',
      '3,751.50  =SUM("a")',
      ' −375.15  10%',
      '  675.27  Tax 20%',
      '========',
      '4,051.62  Total',
    ])
  })

  test('HTML escapes the names and the notes', () => {
    const html = toHtml(printable, format('comma-point'), '27 December 2026')
    expect(html).toContain('<h1>Invoice &lt;7&gt;</h1><p>Kaya &amp; Co, 27 December 2026</p>')
    expect(html).toContain('=SUM(&quot;a&quot;)<small>3 × 1,250.5</small>')
    expect(html).not.toContain('<7>')
  })

  test('HTML contains percentages, but not numbers that equal their amount', () => {
    const { tape: plain } = run('200 + 10 % =', cents)
    const html = toHtml({ name: '', client: '', tape: plain }, format('comma-point'), '')
    expect(html).toContain('<tr><td></td><td>200.00</td><td>200.00</td></tr>')
    expect(html).toContain('<tr><td>10%</td><td>20.00</td><td>220.00</td></tr>')
  })
})
