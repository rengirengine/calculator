import {
  insertLine,
  open,
  press,
  restoreState,
  setRounding,
  type CalculatorState,
  type Key,
  type Line,
} from '@accountant-calculator/core'
import { calculatorSettings, readJson, settingsStore, type Settings } from './settings'
import { storage } from './storage'
import { createStore } from './store'

const KEY = 'calculator'

const currentSettings = () => calculatorSettings(settingsStore.get())

export const calculatorStore = createStore<CalculatorState>(
  restoreState(readJson(KEY), currentSettings()),
  (state, previous) => {
    // Digits change only the draft, which is not stored.
    if (
      state.tape === previous.tape &&
      state.memory === previous.memory &&
      state.document === previous.document &&
      state.recent === previous.recent
    )
      return
    const { tape, memory, document, recent } = state
    storage.set(KEY, JSON.stringify({ tape, memory, document, recent }))
  },
)

export const pressKey = (key: Key): void =>
  calculatorStore.update((state) => press(state, key, currentSettings()))

export const addToTape = (line: Line): void =>
  calculatorStore.update((state) => insertLine(state, line, currentSettings()))

export const openRecent = (index: number): void =>
  calculatorStore.update((state) => {
    const recent = state.recent[index]
    if (!recent) return state
    const others = { ...state, recent: state.recent.filter((_, i) => i !== index) }
    return open(others, currentSettings(), recent.tape, null)
  })

/** New decimals and rounding also apply to the open tape. */
export const changeSettings = (change: Partial<Settings>): void => {
  settingsStore.update((settings) => ({ ...settings, ...change }))
  const isEmpty = calculatorStore.get().tape.lines.length === 0
  if (isEmpty || change.decimals !== undefined || change.rounding !== undefined)
    calculatorStore.update((state) => setRounding(state, currentSettings()))
}
