/**
 * This module contains the list of calculator keys. The buttons of the keypad
 * and the keyboard shortcuts are both defined in this list.
 */

import type { Digit, Key, Operator } from './machine'

export type Keycap = {
  readonly key: Key
  /** Contains the text on the button. */
  readonly label: string
  /** Contains the accessible name of the button. */
  readonly name: string
  /** Selects one of the four button styles in styles.css. */
  readonly look: 'digit' | 'function' | 'operator' | 'equals'
  /** Lists the `KeyboardEvent.key` values of the keyboard shortcuts for this key. */
  readonly shortcuts: readonly string[]
  /** If true, the button spans two of the four columns of the keypad grid. */
  readonly wide?: true
}

const keycap = (
  key: Key,
  label: string,
  name: string,
  look: Keycap['look'],
  ...shortcuts: string[]
): Keycap => ({ key, label, name, look, shortcuts })

const digit = (d: Digit): Keycap => keycap({ kind: 'digit', digit: d }, d, d, 'digit', d)

const operator = (o: Operator, label: string, name: string, ...shortcuts: string[]): Keycap =>
  keycap({ kind: 'operator', operator: o }, label, name, 'operator', ...shortcuts)

const wide = (cap: Keycap): Keycap => ({ ...cap, wide: true })

/** Lists the keys in the order of the keypad grid, row by row from the top, left to right. */
export const keycaps: readonly Keycap[] = [
  keycap({ kind: 'sqrt' }, '√', 'Square root', 'function', 'r'),
  keycap({ kind: 'operator', operator: 'power' }, 'xʸ', 'Power', 'function', '^'),
  keycap({ kind: 'percent' }, '%', 'Percent', 'function', '%'),
  keycap({ kind: 'negate' }, '±', 'Change sign', 'function'),

  wide(keycap({ kind: 'clear' }, 'AC', 'All clear', 'function', 'Escape')),
  keycap({ kind: 'backspace' }, '⌫', 'Backspace', 'function', 'Backspace'),
  operator('divide', '÷', 'Divide', '/'),

  digit('7'),
  digit('8'),
  digit('9'),
  operator('multiply', '×', 'Multiply', '*', 'x'),

  digit('4'),
  digit('5'),
  digit('6'),
  operator('subtract', '−', 'Subtract', '-'),

  digit('1'),
  digit('2'),
  digit('3'),
  operator('add', '+', 'Add', '+'),

  wide(digit('0')),
  keycap({ kind: 'point' }, '.', 'Decimal point', 'digit', '.', ','),
  keycap({ kind: 'equals' }, '=', 'Equals', 'equals', 'Enter', '='),
]

const byShortcut: ReadonlyMap<string, Keycap> = new Map(
  keycaps.flatMap((keycap) => keycap.shortcuts.map((shortcut) => [shortcut, keycap] as const)),
)

/**
 * Returns the keycap for a `KeyboardEvent.key` value, or undefined if the value
 * is not a shortcut. Single characters match in upper case and in lower case.
 * For example, both "x" and "X" return the multiply key, whereas key names such
 * as "Enter" must match exactly.
 */
export const keycapFor = (pressed: string): Keycap | undefined =>
  byShortcut.get(pressed.length === 1 ? pressed.toLowerCase() : pressed)
