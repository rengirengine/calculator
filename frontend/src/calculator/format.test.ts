import { describe, expect, test } from 'vitest'
import { expression, formatNumber, formatTyped } from './format'

describe('formatNumber', () => {
  test.each([
    ['0', '0'],
    ['0.3', '0.3'],
    ['-42', '−42'],
    ['1234567.891', '1,234,567.891'],
    ['9007199254740992', '9,007,199,254,740,992'],
    ['0.0000001', '0.0000001'],
    ['1E-7', '0.0000001'],
  ])('formats %s as %s', (value, expected) => {
    expect(formatNumber(value)).toBe(expected)
  })

  test.each([
    ['1 ÷ 3', '0.3333333333333333333333333333333333', '0.3333333333333333'],
    ['2 ÷ 3', '0.6666666666666666666666666666666667', '0.6666666666666667'],
    ['1 ÷ 3 × 3', '0.9999999999999999999999999999999999', '1'],
    ['√2', '1.414213562373095048801688724209698', '1.414213562373095'],
  ])('rounds the result of %s to 16 significant digits', (_, value, expected) => {
    expect(formatNumber(value)).toBe(expected)
  })

  test.each([
    ['18446744073709551616', '1.84467440737E19'],
    ['1E+40', '1E40'],
    ['-2.5E+40', '−2.5E40'],
    ['1.5E-30', '1.5E−30'],
    ['0.00000012345678901234567', '1.23456789012E−7'],
  ])('uses scientific notation for %s', (value, expected) => {
    expect(formatNumber(value)).toBe(expected)
  })

  // If the complete numbers were passed to Intl.NumberFormat, the first three
  // would be formatted as positive or negative infinity. In Firefox, the fourth
  // would be formatted as "0".
  test.each([
    ['1E+400', '1E400'],
    ['-1E+6144', '−1E6144'],
    ['9.999999999999999999999999999999999E+6144', '1E6145'],
    ['1.234567890123456789E-6143', '1.23456789012E−6143'],
  ])('formats %s, which is outside the range of a 64-bit float, as %s', (value, expected) => {
    expect(formatNumber(value)).toBe(expected)
  })

  test('does not convert the value to a float', () => {
    // 9007199254740993 is 2 to the power of 53 plus 1, which cannot be
    // represented as a 64-bit float. Converted to a float, it would become
    // 9007199254740992.
    expect(formatNumber('9007199254740993')).toBe('9,007,199,254,740,993')
  })
})

describe('formatTyped', () => {
  test.each([
    ['0', '0'],
    ['1234', '1,234'],
    ['1234567.25', '1,234,567.25'],
    ['12.', '12.'],
    ['0.50', '0.50'],
    ['-1234.5', '−1,234.5'],
    ['-0', '−0'],
    ['0.1234567', '0.1234567'],
  ])('formats %s as %s', (text, expected) => {
    expect(formatTyped(text)).toBe(expected)
  })
})

describe('expression', () => {
  test.each([
    [{ operation: 'add', operands: ['1284.5', '12'] }, '1,284.5 + 12'],
    [{ operation: 'subtract', operands: ['5', '-3'] }, '5 − −3'],
    [{ operation: 'multiply', operands: ['6', '7'] }, '6 × 7'],
    [{ operation: 'divide', operands: ['1', '3'] }, '1 ÷ 3'],
    [{ operation: 'power', operands: ['2', '64'] }, '2 ^ 64'],
    [{ operation: 'sqrt', operands: ['2'] }, '√2'],
    [{ operation: 'percentage', operands: ['15', '240'] }, '15% of 240'],
    [{ operation: 'percentage', operands: ['50', '1'] }, '50%'],
  ] as const)('writes %j as %s', (calculation, expected) => {
    expect(expression(calculation)).toBe(expected)
  })
})
