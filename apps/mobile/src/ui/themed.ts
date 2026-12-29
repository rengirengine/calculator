import { useSyncExternalStore } from 'react'
import { settingsStore } from '../state/settings'
import { THEME_NAMES, THEMES, type Colors, type ThemeName } from './themes'

const useThemeName = (): ThemeName => {
  const get = () => settingsStore.get().theme
  return useSyncExternalStore(settingsStore.subscribe, get, get)
}

/** Creates a value for every theme. Returns a hook with the value of the selected theme. */
export const themed = <Value>(create: (colors: Colors) => Value): (() => Value) => {
  const values = Object.fromEntries(
    THEME_NAMES.map((name) => [name, create(THEMES[name].colors)]),
  ) as Record<ThemeName, Value>
  return function useThemed() {
    return values[useThemeName()]
  }
}

export const useTheme = () => THEMES[useThemeName()]
