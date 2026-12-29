/** State of the calculator, and pure functions that return the next state. */

import { CalculationError, Decimal, finite, toText, type DecimalText } from './decimal.ts'
import {
  calculate,
  factorValue,
  totalOf,
  type Factor,
  type FactorOperator,
  type Line,
  type Sign,
  type Tape,
} from './tape.ts'

export type Digits = '0' | '00' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'

export type Key =
  | { readonly kind: 'digit'; readonly digits: Digits }
  | {
      readonly kind:
        | 'point'
        | 'negate'
        | 'backspace'
        | 'percent'
        | 'sqrt'
        | 'equals'
        | 'clear'
        | 'memory-add'
        | 'memory-subtract'
        | 'memory-recall'
        | 'memory-clear'
    }
  | { readonly kind: 'sign'; readonly sign: Sign }
  | { readonly kind: 'factor'; readonly operator: FactorOperator }
  | { readonly kind: 'tax'; readonly direction: 'add' | 'remove' }

/** The number being entered. */
export type Entry = {
  /** As typed, including a trailing "." or zeros, as in "0.50". */
  readonly text: string
  /** False for a recalled number, which the next digit replaces. */
  readonly typed: boolean
  readonly percent: boolean
}

/** The line being entered. */
export type Draft = {
  readonly kind: 'amount' | 'scale'
  readonly sign: Sign
  readonly factors: readonly Factor[]
  /** Operator before `entry`. */
  readonly operator: FactorOperator
  readonly entry: Entry | null
}

/** The open saved calculation, with its tape as last saved. */
export type OpenDocument = {
  readonly id: string
  readonly name: string
  readonly client: string
  readonly saved: Tape
}

export type Recent = { readonly name: string; readonly tape: Tape }

export type CalculatorState = {
  readonly tape: Tape
  readonly draft: Draft
  /** True after the equals key. The next digit starts a new tape. */
  readonly finished: boolean
  readonly memory: DecimalText | null
  readonly error: string | null
  readonly document: OpenDocument | null
  /** Cleared tapes, newest first. */
  readonly recent: readonly Recent[]
}

export type CalculatorSettings = {
  readonly decimals: Tape['decimals']
  readonly rounding: Tape['rounding']
  readonly taxRate: DecimalText
  /** If true, "1234" is 12.34. */
  readonly addMode: boolean
}

const MAX_DIGITS = 16
export const MAX_LINES = 1000
export const MAX_FACTORS = 20
const RECENT_LIMIT = 50

const emptyDraft: Draft = {
  kind: 'amount',
  sign: 'add',
  factors: [],
  operator: 'multiply',
  entry: null,
}

const emptyTape = ({ decimals, rounding }: CalculatorSettings): Tape => ({
  lines: [],
  decimals,
  rounding,
})

export const initialState = (settings: CalculatorSettings): CalculatorState => ({
  tape: emptyTape(settings),
  draft: emptyDraft,
  finished: false,
  memory: null,
  error: null,
  document: null,
  recent: [],
})

/** Returns true if the line being entered does not contain a number. */
export const isBlank = (draft: Draft): boolean => draft.entry === null && draft.factors.length === 0

export const hasUnsavedChanges = ({ tape, document }: CalculatorState): boolean =>
  tape.lines.length > 0 && JSON.stringify(document?.saved) !== JSON.stringify(tape)

/** Starts a new tape. Unsaved changes move to `recent`. */
export const startNew = (
  state: CalculatorState,
  settings: CalculatorSettings,
): CalculatorState => ({
  ...initialState(settings),
  memory: state.memory,
  recent: hasUnsavedChanges(state)
    ? [{ name: state.document?.name ?? '', tape: state.tape }, ...state.recent].slice(
        0,
        RECENT_LIMIT,
      )
    : state.recent,
})

export const open = (
  state: CalculatorState,
  settings: CalculatorSettings,
  tape: Tape,
  document: OpenDocument | null,
): CalculatorState => ({ ...startNew(state, settings), tape, document, finished: true })

/**
 * Add mode applies to added and subtracted amounts, as on an adding machine. It does
 * not apply to factors, percentages or numbers with a typed decimal point.
 */
const hasAutomaticDecimals = (draft: Draft, tape: Tape, addMode: boolean): boolean =>
  addMode &&
  tape.decimals !== 'floating' &&
  tape.decimals > 0 &&
  draft.kind === 'amount' &&
  draft.factors.length === 0 &&
  draft.entry !== null &&
  draft.entry.typed &&
  !draft.entry.percent &&
  !draft.entry.text.includes('.')

/** Returns the entry, with the decimal point of add mode. */
export const entryText = (
  { draft, tape }: Pick<CalculatorState, 'draft' | 'tape'>,
  addMode: boolean,
): string | null => {
  if (!draft.entry) return null
  if (!hasAutomaticDecimals(draft, tape, addMode)) return draft.entry.text
  const decimals = Number(tape.decimals)
  const sign = draft.entry.text.startsWith('-') ? '-' : ''
  const digits = draft.entry.text.replace('-', '').padStart(decimals + 1, '0')
  return `${sign}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`
}

/** Removes a trailing "." and the sign of zero, but keeps typed decimals, as in "89.90". */
const normalized = (text: string): DecimalText =>
  new Decimal(text.replace(/\.$/, '')).isZero() ? '0' : text.replace(/\.$/, '')

/** Returns null before a number is entered. */
const lineOf = (state: CalculatorState, addMode: boolean): Line | null => {
  const { draft } = state
  const text = entryText(state, addMode)
  const factors =
    draft.entry && text !== null
      ? [
          ...draft.factors,
          { operator: draft.operator, value: normalized(text), percent: draft.entry.percent },
        ]
      : draft.factors
  if (factors.length === 0) return null
  return draft.kind === 'scale'
    ? { kind: 'scale', factors, note: '' }
    : { kind: 'amount', sign: draft.sign, factors, note: '' }
}

/** If the result is undefined, only `error` changes. */
const append = (state: CalculatorState, line: Line): CalculatorState => {
  if (state.tape.lines.length >= MAX_LINES)
    return { ...state, error: `The tape is full (${String(MAX_LINES)} lines)` }
  const tape = { ...state.tape, lines: [...state.tape.lines, line] }
  const result = calculate(tape)
  return result.ok
    ? { ...state, tape, draft: emptyDraft, finished: false }
    : { ...state, error: result.message }
}

const commit = (state: CalculatorState, addMode: boolean): CalculatorState => {
  const line = lineOf(state, addMode)
  return line ? append(state, line) : { ...state, draft: emptyDraft }
}

/** Returns the displayed number, which is the entry, the last factor or the total. */
const displayedValue = (state: CalculatorState, addMode: boolean): Decimal => {
  const { entry, factors } = state.draft
  const text = entryText(state, addMode)
  if (entry && text !== null)
    return factorValue({ value: normalized(text), percent: entry.percent })
  const last = factors.at(-1)
  return last ? factorValue(last) : new Decimal(totalOf(state.tape))
}

/** If the calculation fails, only `error` changes. */
const attempt = (state: CalculatorState, change: () => CalculatorState): CalculatorState => {
  try {
    return change()
  } catch (error) {
    if (error instanceof CalculationError) return { ...state, error: error.message }
    throw error
  }
}

/** Returns true if the clear key removes only the entry, and false if it starts a new tape. */
export const clearsEntry = ({ tape, draft }: CalculatorState): boolean =>
  draft.entry !== null && (tape.lines.length > 0 || draft.factors.length > 0)

const withEntry = (state: CalculatorState, entry: Entry | null): CalculatorState => ({
  ...state,
  draft: { ...state.draft, entry },
})

const recalled = (value: Decimal): Entry => ({ text: toText(value), typed: false, percent: false })

const typedText = (entry: Entry | null): string =>
  entry?.typed === true && !entry.percent ? entry.text : ''

const appendDigits = (text: string, digits: Digits): string =>
  Array.from(digits).reduce(
    (result, digit) =>
      result.replace(/\D/g, '').length < MAX_DIGITS
        ? result.replace(/^(-?)0$/, '$1') + digit
        : result,
    text,
  )

const flipSign = (text: string): string => (text.startsWith('-') ? text.slice(1) : `-${text}`)

const erase = (entry: Entry): Entry | null => {
  if (entry.percent) return { ...entry, percent: false }
  if (!entry.typed) return null
  const rest = entry.text.slice(0, -1)
  return /\d/.test(rest) ? { ...entry, text: rest } : null
}

export const press = (
  state: CalculatorState,
  key: Key,
  settings: CalculatorSettings,
): CalculatorState => {
  const { addMode } = settings
  const current = { ...state, error: null }
  const { draft, finished } = current
  /** After the equals key, number keys start a new tape. */
  const fresh = () => (finished ? startNew(current, settings) : current)

  switch (key.kind) {
    case 'digit': {
      const base = fresh()
      const text = appendDigits(typedText(base.draft.entry), key.digits)
      return withEntry(base, { text, typed: true, percent: false })
    }
    case 'point': {
      const base = fresh()
      const text = typedText(base.draft.entry)
      return withEntry(base, {
        text: text.includes('.') ? text : `${text || '0'}.`,
        typed: true,
        percent: false,
      })
    }
    case 'backspace':
      return draft.entry ? withEntry(current, erase(draft.entry)) : current
    case 'negate':
      if (draft.entry)
        return withEntry(current, { ...draft.entry, text: flipSign(draft.entry.text) })
      return finished
        ? withEntry(fresh(), recalled(displayedValue(current, addMode).negated()))
        : withEntry(current, { text: '-0', typed: true, percent: false })
    case 'percent':
      if (draft.entry) return withEntry(current, { ...draft.entry, percent: !draft.entry.percent })
      return finished
        ? withEntry(fresh(), { ...recalled(displayedValue(current, addMode)), percent: true })
        : current
    case 'sqrt':
      return attempt(current, () =>
        withEntry(fresh(), recalled(finite(displayedValue(current, addMode).sqrt()))),
      )
    case 'sign': {
      const next = commit(current, addMode)
      return next.error === null
        ? { ...next, finished: false, draft: { ...next.draft, sign: key.sign } }
        : next
    }
    case 'factor':
      return pressFactor(current, key.operator)
    case 'equals': {
      const next = commit(current, addMode)
      return next.error === null ? { ...next, finished: next.tape.lines.length > 0 } : next
    }
    case 'tax': {
      const next = commit(current, addMode)
      if (next.error !== null || next.tape.lines.length === 0) return next
      const taxed = append(next, {
        kind: 'tax',
        direction: key.direction,
        rate: settings.taxRate,
        note: '',
      })
      return taxed.error === null ? { ...taxed, finished: true } : taxed
    }
    case 'clear':
      return clearsEntry(current) ? withEntry(current, null) : startNew(current, settings)
    case 'memory-add':
    case 'memory-subtract': {
      const next = press(current, { kind: 'equals' }, settings)
      if (next.error !== null) return next
      const total = new Decimal(totalOf(next.tape))
      const memory = new Decimal(next.memory ?? 0)
      return attempt(next, () => ({
        ...next,
        memory: toText(
          finite(key.kind === 'memory-add' ? memory.plus(total) : memory.minus(total)),
        ),
      }))
    }
    case 'memory-recall':
      return current.memory === null
        ? current
        : withEntry(fresh(), recalled(new Decimal(current.memory)))
    case 'memory-clear':
      return { ...current, memory: null }
  }
}

/**
 * Applies ×, ÷ or power to the displayed number. If that is the total, the draft
 * becomes a `scale` line.
 */
const pressFactor = (state: CalculatorState, operator: FactorOperator): CalculatorState => {
  const { draft, tape } = state
  if (draft.entry) {
    if (draft.factors.length >= MAX_FACTORS - 1)
      return { ...state, error: `The line is full (${String(MAX_FACTORS)} numbers)` }
    // Add mode does not apply to factors.
    const { text, percent } = draft.entry
    const factor = { operator: draft.operator, value: normalized(text), percent }
    return {
      ...state,
      draft: { ...draft, factors: [...draft.factors, factor], operator, entry: null },
    }
  }
  if (!isBlank(draft)) return { ...state, draft: { ...draft, operator } }
  return tape.lines.length > 0
    ? { ...state, finished: false, draft: { ...emptyDraft, kind: 'scale', operator } }
    : {
        ...state,
        draft: {
          ...emptyDraft,
          factors: [{ operator: 'multiply', value: '0', percent: false }],
          operator,
        },
      }
}

/** Appends a finished line, such as the result of a tool. */
export const insertLine = (
  state: CalculatorState,
  line: Line,
  { addMode }: CalculatorSettings,
): CalculatorState => {
  const next = commit({ ...state, error: null }, addMode)
  return next.error === null ? append(next, line) : next
}

/** If the result is undefined, only `error` changes. */
const withLines = (state: CalculatorState, lines: readonly Line[]): CalculatorState => {
  const tape = { ...state.tape, lines }
  const result = calculate(tape)
  return result.ok
    ? { ...state, tape, error: null, finished: state.finished && lines.length > 0 }
    : { ...state, error: `Line ${String(result.index + 1)}: ${result.message}` }
}

export const replaceLine = (state: CalculatorState, index: number, line: Line): CalculatorState =>
  withLines(
    state,
    state.tape.lines.map((existing, i) => (i === index ? line : existing)),
  )

export const removeLine = (state: CalculatorState, index: number): CalculatorState =>
  withLines(
    state,
    state.tape.lines.filter((_, i) => i !== index),
  )

export const setRounding = (
  state: CalculatorState,
  { decimals, rounding }: Pick<Tape, 'decimals' | 'rounding'>,
): CalculatorState => ({ ...state, tape: { ...state.tape, decimals, rounding } })
