/**
 * This module defines the state of the calculator and two pure functions that
 * calculate a new state. `press(state, key)` returns the state after a key
 * press, whereas `settle(state, calculation, outcome)` returns the state after
 * the API response for a calculation.
 *
 * The functions do not perform arithmetic or send HTTP requests. When a key
 * such as the equals key requires a result from the API, `press` only stores
 * the calculation in `state.pending`. The hook in useCalculator.ts sends the
 * request and calls `settle` with the outcome.
 */

/**
 * Decimal numbers are stored in strings, such as "-12.5" or "1.5E+40". The
 * frontend does not convert these strings to the JavaScript `number` type,
 * because a 64-bit float cannot represent all the digits of a result.
 */
export type Decimal = string

export type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'

export type Operator = 'add' | 'subtract' | 'multiply' | 'divide' | 'power'

/**
 * Contains the operation name and the operands of one
 * `POST /api/v1/operations/{operation}` request.
 */
export type Calculation =
  | { readonly operation: Operator | 'percentage'; readonly operands: readonly [Decimal, Decimal] }
  | { readonly operation: 'sqrt'; readonly operands: readonly [Decimal] }

/** Represents a history item, which is a calculation with the result that the API returned. */
export type Line = { readonly calculation: Calculation; readonly result: Decimal }

/**
 * Describes the inputs that `press` accepts. All kinds except `recall`
 * correspond to buttons of the keypad. When the user selects a history item, a
 * `recall` key with that item is passed to `press`, which copies the result of
 * the item to the display.
 */
export type Key =
  | { readonly kind: 'digit'; readonly digit: Digit }
  | { readonly kind: 'point' }
  | { readonly kind: 'negate' }
  | { readonly kind: 'backspace' }
  | { readonly kind: 'operator'; readonly operator: Operator }
  | { readonly kind: 'sqrt' }
  | { readonly kind: 'percent' }
  | { readonly kind: 'equals' }
  | { readonly kind: 'clear' }
  | { readonly kind: 'recall'; readonly line: Line }

/**
 * Describes the number in the display.
 *
 * While the user enters a number, the entry has the kind `typed`. Digits are
 * appended to `text`, which contains the characters exactly as entered.
 * Therefore, the text can end with "." or with zeros, as in "0.50".
 *
 * The entry has the kind `result` when it contains a result from the API or
 * from a history item. After a result, the next digit is the first digit of a
 * new number. `calculation` is the calculation of the result, or null after the
 * user has changed the sign of the result.
 */
export type Entry =
  | { readonly kind: 'typed'; readonly text: string }
  | { readonly kind: 'result'; readonly text: Decimal; readonly calculation: Calculation | null }

/**
 * Contains the first operand and the operator of an operation whose second
 * operand has not been entered, such as 12 and `multiply`.
 */
export type Held = { readonly operand: Decimal; readonly operator: Operator }

/** Describes a requested calculation whose response has not arrived yet. */
export type Pending = {
  readonly calculation: Calculation
  /** This value is assigned to `state.held` when the result arrives. */
  readonly held: Held | null
  /** Contains the keys that were pressed after the request, in the order of the presses. */
  readonly queue: readonly Key[]
}

/** Describes the outcome of an API request, which is a result or an error message for the user. */
export type Outcome =
  { readonly ok: true; readonly value: Decimal } | { readonly ok: false; readonly error: string }

export type State = {
  readonly held: Held | null
  /**
   * The entry is null if the user has not entered a number since the last
   * operator key or Clear.
   */
  readonly entry: Entry | null
  /** Contains at most `HISTORY_LIMIT` completed calculations, with the newest first. */
  readonly history: readonly Line[]
  readonly pending: Pending | null
  /** Contains the error message of a failed calculation until the next key press. */
  readonly error: string | null
}

export const initial: State = { held: null, entry: null, history: [], pending: null, error: null }

/**
 * This constant is the maximum number of digits in a typed number. Results are
 * rounded to the same number of significant digits for the display.
 */
export const MAX_DIGITS = 16

const HISTORY_LIMIT = 50

/**
 * Returns the state after a key press.
 *
 * Clear is always applied immediately and resets the state except for the
 * history. If a calculation was pending, `settle` ignores its outcome when it
 * arrives.
 *
 * Other keys that are pressed while a calculation is pending are appended to
 * `pending.queue`, from which `settle` applies them after the result arrives.
 * Therefore, the keys are applied in the order in which the user pressed them,
 * regardless of the response time of the API.
 */
export const press = (state: State, key: Key): State => {
  if (key.kind === 'clear') return { ...initial, history: state.history }
  if (state.pending) {
    return { ...state, pending: { ...state.pending, queue: [...state.pending.queue, key] } }
  }
  return step({ ...state, error: null }, key)
}

/**
 * Returns the state after the API outcome for `calculation`.
 *
 * The outcome is applied only if `calculation` is the same object as
 * `state.pending.calculation`. Otherwise, the state is returned unchanged.
 * Because of this check, the outcome of a request that was sent before a Clear
 * is ignored.
 *
 * On success, the result becomes the displayed number and the first history
 * item, after which the queued keys are applied in order.
 *
 * On failure, the function discards the queued keys and sets `error` to the
 * message without changing `held` or `entry`. Apart from `error`, the new state
 * is equal to the state before the key press that requested the calculation.
 * Therefore, the user can correct an operand and press the key again.
 */
export const settle = (state: State, calculation: Calculation, outcome: Outcome): State => {
  const { pending } = state
  if (pending?.calculation !== calculation) return state
  if (!outcome.ok) return { ...state, pending: null, error: outcome.error }

  const line = { calculation, result: outcome.value }
  return pending.queue.reduce(press, {
    ...state,
    pending: null,
    held: pending.held,
    entry: result(line.result, calculation),
    history: [line, ...state.history].slice(0, HISTORY_LIMIT),
  })
}

/** Returns the state after any key except Clear for a state without a pending calculation. */
const step = (state: State, key: Exclude<Key, { kind: 'clear' }>): State => {
  const { held, entry } = state
  switch (key.kind) {
    case 'digit':
      return { ...state, entry: typed(appendDigit(typedText(entry), key.digit)) }
    case 'point':
      return { ...state, entry: typed(appendPoint(typedText(entry))) }
    case 'backspace':
      return entry?.kind === 'typed' ? { ...state, entry: erase(entry.text) } : state
    case 'negate':
      return { ...state, entry: negate(entry) }
    case 'recall':
      return { ...state, entry: result(key.line.result, key.line.calculation) }
    case 'operator':
      // If both operands are present, the held operation is requested first, as
      // with the equals key. The operator key is appended to the queue and
      // applied to the result. For example, the keys "12 × 4 +" result in a
      // request for the product of 12 and 4, with the addition in the queue.
      //
      // If the second operand is missing, the displayed number becomes the held
      // operand with this operator. The same branch replaces the held operator
      // when the user presses two operator keys in a row.
      return held && entry
        ? press(press(state, { kind: 'equals' }), key)
        : { ...state, held: { operand: value(state), operator: key.operator }, entry: null }
    case 'equals':
      return held && entry
        ? request(state, { operation: held.operator, operands: [held.operand, value(state)] }, null)
        : state
    case 'sqrt':
      // The held operation does not change. Therefore, the result of the keys
      // "9 + 16 √ =" is the sum of 9 and 4.
      return request(state, { operation: 'sqrt', operands: [value(state)] }, held)
    case 'percent':
      return request(
        state,
        { operation: 'percentage', operands: [value(state), percentBase(held)] },
        held,
      )
  }
}

const request = (state: State, calculation: Calculation, held: Held | null): State => ({
  ...state,
  pending: { calculation, held, queue: [] },
})

/**
 * Returns the displayed number as an operand, which is the entry without a
 * trailing ".". If the entry is null, the function returns the held operand, or
 * "0" if the held operand is null as well.
 */
const value = ({ entry, held }: State): Decimal =>
  entry ? entry.text.replace(/\.$/, '') : (held?.operand ?? '0')

/**
 * Returns the second operand for the `percentage` operation of the API, where
 * `percentage(a, b)` calculates a percent of b.
 *
 * After the addition or subtraction key, b is the held operand. For example,
 * the keys "200 + 10 %" result in a request for 10 percent of 200, which is 20.
 * After the equals key, the result is 220.
 *
 * In all other cases, b is 1. For example, the result of "50 %" is 0.5.
 * Similarly, the result of "200 × 10 % =" is the product of 200 and 0.1.
 */
const percentBase = (held: Held | null): Decimal =>
  held?.operator === 'add' || held?.operator === 'subtract' ? held.operand : '1'

const typed = (text: string): Entry => ({ kind: 'typed', text })

const result = (text: Decimal, calculation: Calculation | null): Entry => ({
  kind: 'result',
  text,
  calculation,
})

/**
 * Returns the text to which a digit or a decimal point is appended, which is
 * the typed text or, if the entry is not a typed number, an empty string.
 */
const typedText = (entry: Entry | null): string => (entry?.kind === 'typed' ? entry.text : '')

/**
 * Appends a digit, which replaces the zero if the text is "0" or "-0". If the
 * text already has `MAX_DIGITS` digits, it is returned unchanged.
 */
const appendDigit = (text: string, digit: Digit): string =>
  text.replace(/\D/g, '').length < MAX_DIGITS ? text.replace(/^(-?)0$/, '$1') + digit : text

const appendPoint = (text: string): string => (text.includes('.') ? text : `${text || '0'}.`)

/**
 * Removes the last character. If the remaining text does not contain a digit,
 * the function returns null, which is the empty entry.
 */
const erase = (text: string): Entry | null => {
  const rest = text.slice(0, -1)
  return /\d/.test(rest) ? typed(rest) : null
}

const flipSign = (text: string): string => (text.startsWith('-') ? text.slice(1) : `-${text}`)

/**
 * Changes the sign of the entry.
 *
 * The kind of the entry does not change. For a result, `calculation` is set to
 * null, because the negated number is not the result of that calculation. If
 * the entry is null, the new entry is the typed text "-0", after which the user
 * can enter the digits.
 */
const negate = (entry: Entry | null): Entry =>
  entry?.kind === 'result'
    ? result(flipSign(entry.text), null)
    : typed(flipSign(entry?.text ?? '0'))
