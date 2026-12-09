/** The pure functions in this module convert the calculator state to the text on the screen. */

import { MAX_DIGITS, type Calculation, type Decimal, type Operator, type State } from './machine'

const symbols: Readonly<Record<Operator, string>> = {
  add: '+',
  subtract: '−',
  multiply: '×',
  divide: '÷',
  power: '^',
}

const plain = new Intl.NumberFormat('en-US', { maximumSignificantDigits: MAX_DIGITS })

const scientific = new Intl.NumberFormat('en-US', {
  notation: 'scientific',
  maximumSignificantDigits: 12,
})

/** Replaces all ASCII hyphens with the minus sign U+2212. */
const minus = (text: string): string => text.replaceAll('-', '−')

/** Returns the number of digits in a formatted number, excluding a leading "0.". */
const digitCount = (text: string): number => text.replace(/^-?0\.|\D/g, '').length

/**
 * Formats a result for the display.
 *
 * Results from the API have up to 34 significant digits. This function rounds
 * them to 16 significant digits and separates groups of three digits with
 * commas, as in "1,234,567.891".
 *
 * If the rounded number still has more than 16 digits in plain notation,
 * which is the case for very large numbers and for numbers very close to
 * zero, the function uses scientific notation with 12 significant digits, as
 * in "1.84467440737E19".
 */
export const formatNumber = (value: Decimal): string => {
  const [coefficient = '', exponent = '0'] = value.split('E')
  const power = Number(exponent)
  // With an exponent above 16 or below -16, the plain notation would have more
  // than 16 digits, because the API returns such numbers with one digit before
  // the decimal point.
  if (Math.abs(power) <= MAX_DIGITS) {
    // `Intl.NumberFormat` rounds the digits of the decimal string without
    // converting the value to a 64-bit float.
    const text = plain.format(value as Intl.StringNumericLiteral)
    if (digitCount(text) <= MAX_DIGITS) return minus(text)
  }
  return minus(formatScientific(coefficient, power))
}

/**
 * Formats the number `coefficient` times 10 to the power of `power` in
 * scientific notation with 12 significant digits.
 *
 * Only the coefficient is formatted with `Intl.NumberFormat`. The exponent in
 * the formatted coefficient is added to `power`. For example, the coefficient
 * "9.9999999999999" is formatted as "1E1", which results in "1E41" for a
 * `power` of 40.
 *
 * The complete number is not passed to `Intl.NumberFormat`, because its range
 * is that of a 64-bit float. Decimal strings above 1.8E308 are formatted as the
 * infinity sign. In Firefox, strings below 5E-324 are formatted as "0".
 * However, the API returns numbers with exponents from -6143 to 6144.
 */
const formatScientific = (coefficient: string, power: number): string => {
  const formatted = scientific.format(coefficient as Intl.StringNumericLiteral)
  const [digits = '', shift = '0'] = formatted.split('E')
  return `${digits}E${String(power + Number(shift))}`
}

/**
 * Formats a number that the user is typing. Commas are inserted only in the
 * integer part, while the decimal point and the digits after it are not
 * changed. Therefore, a trailing "." or "0" remains visible, as in "1,234." for
 * "1234." and "0.50" for "0.50".
 */
export const formatTyped = (text: string): string => {
  const [whole = '', ...fraction] = text.split('.')
  return minus([whole.replace(/\B(?=(\d{3})+$)/g, ','), ...fraction].join('.'))
}

/**
 * Formats a calculation as text, such as "12 × 4", "√9" or "15% of 240".
 * Percentages whose second operand is 1 are written without that operand, as in
 * "50%".
 */
export const expression = (calculation: Calculation): string => {
  switch (calculation.operation) {
    case 'sqrt': {
      const [x] = calculation.operands
      return `√${formatNumber(x)}`
    }
    case 'percentage': {
      const [rate, base] = calculation.operands
      return base === '1'
        ? `${formatNumber(rate)}%`
        : `${formatNumber(rate)}% of ${formatNumber(base)}`
    }
    default: {
      const [left, right] = calculation.operands
      return `${formatNumber(left)} ${symbols[calculation.operation]} ${formatNumber(right)}`
    }
  }
}

/**
 * Returns the text of the number in the display, which is the typed number or
 * the result in `entry`. If `entry` is null, the text is the held operand, or
 * "0" if `held` is null as well.
 */
export const readout = ({ entry, held }: State): string =>
  entry?.kind === 'typed'
    ? formatTyped(entry.text)
    : formatNumber(entry?.text ?? held?.operand ?? '0')

/**
 * Returns the text of the line above the number. The text is "12 ×" while an
 * operation is held, "12 × 4 =" while the display contains the result of that
 * calculation, and an empty string in all other cases.
 */
export const caption = ({ entry, held }: State): string => {
  if (held) return `${formatNumber(held.operand)} ${symbols[held.operator]}`
  if (entry?.kind === 'result' && entry.calculation) return `${expression(entry.calculation)} =`
  return ''
}
