import {
  initialState,
  press,
  type CalculatorSettings,
  type CalculatorState,
  type Key,
} from '../src/index.ts'

export const settings: CalculatorSettings = {
  decimals: 'floating',
  rounding: 'half-up',
  taxRate: '20',
  addMode: false,
}

export const cents: CalculatorSettings = { ...settings, decimals: 2 }

const KEYS: Readonly<Record<string, Key>> = {
  '+': { kind: 'sign', sign: 'add' },
  '−': { kind: 'sign', sign: 'subtract' },
  '×': { kind: 'factor', operator: 'multiply' },
  '÷': { kind: 'factor', operator: 'divide' },
  '^': { kind: 'factor', operator: 'power' },
  '=': { kind: 'equals' },
  '.': { kind: 'point' },
  '%': { kind: 'percent' },
  '±': { kind: 'negate' },
  '√': { kind: 'sqrt' },
  '⌫': { kind: 'backspace' },
  C: { kind: 'clear' },
  'M+': { kind: 'memory-add' },
  'M−': { kind: 'memory-subtract' },
  MR: { kind: 'memory-recall' },
  MC: { kind: 'memory-clear' },
  'TAX+': { kind: 'tax', direction: 'add' },
  'TAX−': { kind: 'tax', direction: 'remove' },
}

/** Converts a script such as "12 × 4 =" to keys, one per digit. */
export const keysOf = (script: string): Key[] =>
  script.split(/\s+/).flatMap((word): Key[] => {
    const key = KEYS[word]
    if (key) return [key]
    return Array.from(word).map((character) => {
      const single = KEYS[character]
      return single ?? { kind: 'digit', digits: character as '0' }
    })
  })

export const run = (
  script: string,
  options: CalculatorSettings = settings,
  start: CalculatorState = initialState(options),
): CalculatorState => keysOf(script).reduce((state, key) => press(state, key, options), start)
