/** Text for numbers and lines. */

import { entryText, type CalculatorState } from './calculator.ts'
import { Decimal, type Decimals, type DecimalText } from './decimal.ts'
import { totalOf, type Factor, type FactorOperator, type Line, type Tape } from './tape.ts'

export type Separators =
  'comma-point' | 'point-comma' | 'space-comma' | 'apostrophe-point' | 'indian'

export type NumberFormat = {
  readonly separators: Separators
  /** If true, negative amounts look like "(12.50)". */
  readonly parentheses: boolean
}

type Style = { readonly group: string; readonly decimal: string; readonly groups: RegExp }

const THREES = /\B(?=(\d{3})+$)/g
// Comma positions in the Indian system, as in "12,34,567".
const INDIAN = /\B(?=(?:\d{2})*\d{3}$)/g

const STYLES: Readonly<Record<Separators, Style>> = {
  'comma-point': { group: ',', decimal: '.', groups: THREES },
  'point-comma': { group: '.', decimal: ',', groups: THREES },
  'space-comma': { group: '\u00a0', decimal: ',', groups: THREES },
  'apostrophe-point': { group: '’', decimal: '.', groups: THREES },
  indian: { group: ',', decimal: '.', groups: INDIAN },
}

export const decimalSeparator = ({ separators }: NumberFormat): string => STYLES[separators].decimal

const MAX_DISPLAY_DIGITS = 16
const SCIENTIFIC_DIGITS = 12

/** Adds separators to a plain number, such as "-1234.50". */
const separate = (text: string, { separators }: NumberFormat): string => {
  const { group, decimal, groups } = STYLES[separators]
  const [whole = '', ...fraction] = text.replace('-', '').split('.')
  const sign = text.startsWith('-') ? '−' : ''
  return sign + [whole.replace(groups, group), ...fraction].join(decimal)
}

const digitCount = (text: string): number => text.replace(/^-?0\.|\D/g, '').length

/**
 * Rounds to 16 digits. Zeros after the decimal point count as digits, as in
 * "0.0333333333333333", unless fewer digits than in scientific notation would remain.
 */
const roundForDisplay = (number: Decimal): Decimal => {
  const rounded = number.toSignificantDigits(MAX_DISPLAY_DIGITS)
  return rounded.abs().lt('0.00001') ? rounded : rounded.toDecimalPlaces(MAX_DISPLAY_DIGITS)
}

/**
 * Formats a number with all its decimals, rounded to 16 digits. Longer numbers use
 * scientific notation, as in "1.84467440737E19".
 */
export const formatNumber = (value: DecimalText, format: NumberFormat): string => {
  const rounded = roundForDisplay(new Decimal(value))
  const plain = rounded.toFixed()
  if (digitCount(plain) <= MAX_DISPLAY_DIGITS) {
    // Keeps typed zeros, as in "89.90".
    const typed = /^-?\d+\.(\d+)$/.exec(value)?.[1]?.length ?? 0
    const padded = rounded.toFixed(Math.max(typed, rounded.decimalPlaces()))
    return separate(digitCount(padded) <= MAX_DISPLAY_DIGITS ? padded : plain, format)
  }
  const [coefficient = '', exponent = '0'] = rounded
    .toSignificantDigits(SCIENTIFIC_DIGITS)
    .toExponential()
    .split('e')
  return `${separate(coefficient, format)}E${String(Number(exponent)).replace('-', '−')}`
}

/** Formats an amount with fixed decimals, as in "1,234.50". */
export const formatAmount = (
  value: DecimalText,
  decimals: Decimals,
  format: NumberFormat,
): string => {
  const number = new Decimal(value)
  const plain = decimals === 'floating' ? null : number.abs().toFixed(decimals)
  const text =
    plain === null || digitCount(plain) > MAX_DISPLAY_DIGITS + 4
      ? formatNumber(toUnsigned(value), format)
      : separate(plain, format)
  if (!number.isNegative() || number.isZero()) return text
  return format.parentheses ? `(${text})` : `−${text}`
}

const toUnsigned = (value: DecimalText): DecimalText => value.replace(/^-/, '')

export const SYMBOLS: Readonly<Record<FactorOperator, string>> = {
  multiply: '×',
  divide: '÷',
  power: '^',
}

const formatFactor = (factor: Factor, format: NumberFormat): string =>
  `${formatNumber(factor.value, format)}${factor.percent ? '%' : ''}`

const withOperator =
  (format: NumberFormat) =>
  (factor: Factor): string =>
    `${SYMBOLS[factor.operator]} ${formatFactor(factor, format)}`

const formatFactors = (factors: readonly Factor[], format: NumberFormat): string =>
  factors
    .map((factor, index) =>
      index === 0 ? formatFactor(factor, format) : withOperator(format)(factor),
    )
    .join(' ')

/** Returns the calculation of a line without its sign, such as "3 × 19.99" or "Total × 4". */
export const describeLine = (line: Line, format: NumberFormat): string => {
  switch (line.kind) {
    case 'amount':
      return formatFactors(line.factors, format)
    case 'scale':
      return ['Total', ...line.factors.map(withOperator(format))].join(' ')
    case 'tax':
      return `Tax ${formatNumber(line.rate, format)}%${line.direction === 'remove' ? ' removed' : ''}`
  }
}

/** Returns the calculation of a line, or null for a single number, which equals its amount. */
export const lineDetail = (line: Line, format: NumberFormat): string | null =>
  line.kind === 'amount' && line.factors.length === 1 && !line.factors[0]?.percent
    ? null
    : describeLine(line, format)

/** Returns the displayed number, which is the entry, the last factor or the total. */
export const readout = (
  state: Pick<CalculatorState, 'draft' | 'tape'>,
  addMode: boolean,
  format: NumberFormat,
): string => {
  const { draft, tape } = state
  const text = entryText(state, addMode)
  if (draft.entry && text !== null) {
    const number = draft.entry.typed ? separate(text, format) : formatNumber(text, format)
    return `${number}${draft.entry.percent ? '%' : ''}`
  }
  const last = draft.factors.at(-1)
  return last ? formatFactor(last, format) : formatAmount(totalOf(tape), tape.decimals, format)
}

const lineWithSign = (line: Line, index: number, format: NumberFormat): string => {
  if (line.kind === 'scale') return line.factors.map(withOperator(format)).join(' ')
  if (line.kind === 'tax') return `${line.direction === 'add' ? '+' : '−'} tax`
  const sign = line.sign === 'subtract' ? '− ' : index === 0 ? '' : '+ '
  return sign + describeLine(line, format)
}

const CAPTION_LINES = 4

/** Returns the text above the number, such as "12 × 4 +". It covers the last four lines. */
export const caption = (
  { tape, draft, finished }: Pick<CalculatorState, 'tape' | 'draft' | 'finished'>,
  format: NumberFormat,
): string => {
  const { lines } = tape
  const hidden = Math.max(0, lines.length - CAPTION_LINES)
  const previous = lines
    .slice(hidden)
    .map((line, index) => lineWithSign(line, index + hidden, format))
  if (finished) return [...(hidden > 0 ? ['…'] : []), ...previous, '='].join(' ')

  const isFirst = lines.length === 0
  const sign = draft.sign === 'subtract' ? '−' : '+'
  const factors =
    draft.kind === 'scale'
      ? draft.factors.map(withOperator(format))
      : draft.factors.length > 0
        ? [formatFactors(draft.factors, format)]
        : []
  return [
    ...(hidden > 0 ? ['…'] : []),
    ...previous,
    ...(draft.kind === 'amount' && !(isFirst && draft.sign === 'add') ? [sign] : []),
    ...factors,
    ...(draft.kind === 'scale' || factors.length > 0 ? [SYMBOLS[draft.operator]] : []),
  ].join(' ')
}

export const formatTotal = (tape: Tape, format: NumberFormat): string =>
  formatAmount(totalOf(tape), tape.decimals, format)

const SEPARATORS = /[.,\s\u00a0\u202f’']/g
const PLAIN_NUMBER = /^-?(?:\d{1,20}(?:\.\d{0,40})?|\.\d{1,40})$/

/**
 * Reads a number from an input, or returns null.
 *
 * Separators of all formats are accepted if the groups are complete. With decimal
 * commas, "1.500" is 1500. "1.5" is always 1.5, because ".5" is not a complete group.
 * "1.234.567" is always 1234567, because a number has only one decimal separator.
 */
export const parseNumber = (text: string, format: NumberFormat): DecimalText | null => {
  const { decimal } = STYLES[format.separators]
  const trimmed = text.trim().replace('−', '-')
  const first = trimmed.indexOf(decimal)
  const position = first === trimmed.lastIndexOf(decimal) ? first : -1
  const whole = position < 0 ? trimmed : trimmed.slice(0, position)
  const fraction = position < 0 ? '' : trimmed.slice(position + 1)
  const isGrouped = /^-?\d{1,3}(?:[.,\s\u00a0\u202f’']\d{2,3})*[.,\s\u00a0\u202f’']\d{3}$/.test(
    whole,
  )
  const isSimple = /^-?\d*$/.test(whole)
  const plain =
    isGrouped || isSimple
      ? `${whole.replace(SEPARATORS, '')}.${fraction}`
      : trimmed.replace(',', '.')
  const number = plain.replace(/\.$/, '')
  return PLAIN_NUMBER.test(number) ? new Decimal(number).toFixed() : null
}

/** Returns the text for an input, without group separators. */
export const editNumber = (value: DecimalText, format: NumberFormat): string =>
  value.replace('.', decimalSeparator(format))
