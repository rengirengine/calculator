import {
  tapeSchema,
  type CalculatorSettings,
  type NumberFormat,
  type Separators,
} from '@accountant-calculator/core'
import { getLocales } from 'expo-localization'
import { z } from 'zod'
import { THEME_NAMES } from '../ui/themes'
import { storage } from './storage'
import { createStore } from './store'

const KEY = 'settings'

/** Separators of the device region. */
const regionalSeparators = (): Separators => {
  const [locale] = getLocales()
  if (locale.regionCode === 'IN') return 'indian'
  if (locale.digitGroupingSeparator === '’' || locale.digitGroupingSeparator === "'")
    return 'apostrophe-point'
  if (locale.decimalSeparator !== ',') return 'comma-point'
  return locale.digitGroupingSeparator === '.' ? 'point-comma' : 'space-comma'
}

const settingsSchema = z.object({
  mode: z.enum(['accountant', 'standard']).default('accountant'),
  decimals: tapeSchema.shape.decimals.default(2),
  rounding: tapeSchema.shape.rounding.default('half-up'),
  taxRate: z.string().default('20'),
  addMode: z.boolean().default(false),
  separators: z
    .enum(['comma-point', 'point-comma', 'space-comma', 'apostrophe-point', 'indian'])
    .default(regionalSeparators),
  parentheses: z.boolean().default(false),
  theme: z.enum(THEME_NAMES).default('sky'),
})

export type Settings = z.infer<typeof settingsSchema>

/** Returns null if the value is missing or invalid. */
export const readJson = (key: string): unknown => {
  try {
    return JSON.parse(storage.get(key) ?? 'null') as unknown
  } catch {
    return null
  }
}

export const settingsStore = createStore<Settings>(
  settingsSchema.safeParse(readJson(KEY) ?? {}).data ?? settingsSchema.parse({}),
  (settings) => storage.set(KEY, JSON.stringify(settings)),
)

/** Settings for new tapes. Standard mode does not round. */
export const calculatorSettings = (settings: Settings): CalculatorSettings =>
  settings.mode === 'accountant' ? settings : { ...settings, decimals: 'floating', addMode: false }

export const numberFormat = ({ separators, parentheses }: Settings): NumberFormat => ({
  separators,
  parentheses,
})
