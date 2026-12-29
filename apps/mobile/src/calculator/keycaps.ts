/** Keys and shortcuts of both keypads. */

import type { Digits, FactorOperator, Key, Sign } from '@accountant-calculator/core'

export type Action = Key | { readonly kind: 'note' }

export type Keycap = {
  readonly action: Action
  readonly label: string
  /** Accessible name. */
  readonly name: string
  readonly look: 'digit' | 'function' | 'operator' | 'equals'
  /** `KeyboardEvent.key` values. */
  readonly shortcuts: readonly string[]
  /** Columns that the key covers, 1 by default. */
  readonly columns?: number
}

const keycap = (
  action: Action,
  label: string,
  name: string,
  look: Keycap['look'],
  ...shortcuts: string[]
): Keycap => ({ action, label, name, look, shortcuts })

const digit = (digits: Digits): Keycap =>
  keycap({ kind: 'digit', digits }, digits, digits, 'digit', ...(digits === '00' ? [] : [digits]))

const sign = (value: Sign, label: string, name: string, shortcut: string): Keycap =>
  keycap({ kind: 'sign', sign: value }, label, name, 'operator', shortcut)

const factor = (
  operator: FactorOperator,
  label: string,
  name: string,
  look: Keycap['look'],
  ...shortcuts: string[]
): Keycap => keycap({ kind: 'factor', operator }, label, name, look, ...shortcuts)

const point = keycap({ kind: 'point' }, '.', 'Decimal point', 'digit', '.', ',')
const backspace = keycap({ kind: 'backspace' }, '⌫', 'Backspace', 'function', 'Backspace')
const negate = keycap({ kind: 'negate' }, '±', 'Change sign', 'function')
const clear = keycap({ kind: 'clear' }, 'AC', 'All clear', 'function', 'Escape', 'Delete')
const equals = keycap({ kind: 'equals' }, '=', 'Equals', 'equals', '=', 'Enter')
const add = sign('add', '+', 'Add', '+')
const subtract = sign('subtract', '−', 'Subtract', '-')
const multiply = factor('multiply', '×', 'Multiply', 'operator', '*', 'x')
const divideKey = factor('divide', '÷', 'Divide', 'operator', '/')
const percent = (look: Keycap['look']) => keycap({ kind: 'percent' }, '%', 'Percent', look, '%')

export const STANDARD: readonly (readonly Keycap[])[] = [
  [
    keycap({ kind: 'sqrt' }, '√', 'Square root', 'function', 'r'),
    factor('power', 'xʸ', 'Power', 'function', '^'),
    percent('function'),
    negate,
  ],
  [{ ...clear, columns: 2 }, backspace, divideKey],
  [digit('7'), digit('8'), digit('9'), multiply],
  [digit('4'), digit('5'), digit('6'), subtract],
  [digit('1'), digit('2'), digit('3'), add],
  [{ ...digit('0'), columns: 2 }, point, equals],
]

/**
 * Laid out like a desktop adding machine, with a large plus key. `functions` are the
 * two top rows. `operators` are the two columns beside the digits.
 */
export const ACCOUNTANT = {
  functions: [
    [
      keycap({ kind: 'memory-clear' }, 'MC', 'Clear memory', 'function'),
      keycap({ kind: 'memory-recall' }, 'MR', 'Recall memory', 'function', 'm'),
      keycap({ kind: 'memory-subtract' }, 'M−', 'Subtract from memory', 'function'),
      keycap({ kind: 'memory-add' }, 'M+', 'Add to memory', 'function'),
      keycap({ kind: 'note' }, 'Note', 'Add a note to the last line', 'function', 'n'),
    ],
    [
      clear,
      backspace,
      negate,
      keycap({ kind: 'tax', direction: 'remove' }, 'TAX−', 'Remove tax', 'function'),
      keycap({ kind: 'tax', direction: 'add' }, 'TAX+', 'Add tax', 'function', 't'),
    ],
  ],
  digits: [
    [digit('7'), digit('8'), digit('9')],
    [digit('4'), digit('5'), digit('6')],
    [digit('1'), digit('2'), digit('3')],
    [digit('0'), digit('00'), point],
  ],
  operators: [
    [percent('operator'), subtract, add],
    [divideKey, multiply, equals],
  ],
} as const satisfies Record<string, readonly (readonly Keycap[])[]>

export const KEYPADS = {
  standard: STANDARD.flat(),
  accountant: [ACCOUNTANT.functions, ACCOUNTANT.digits, ACCOUNTANT.operators].flat(2),
} as const satisfies Record<string, readonly Keycap[]>
