import {
  open,
  removeFromLibrary,
  restoreCalculation,
  saveToLibrary,
  type Library,
} from '@accountant-calculator/core'
import { randomUUID } from 'expo-crypto'
import { calculatorStore } from './calculator'
import { calculatorSettings, readJson, settingsStore } from './settings'
import { storage } from './storage'
import { createStore } from './store'

const PREFIX = 'calculation/'

const restoreLibrary = (): Library =>
  Object.fromEntries(
    storage
      .keys()
      .filter((key) => key.startsWith(PREFIX))
      .flatMap((key) => {
        const calculation = restoreCalculation(readJson(key))
        return calculation ? [[calculation.id, calculation] as const] : []
      }),
  )

/** One key per calculation, to avoid writing the whole library after each change. */
export const libraryStore = createStore<Library>(restoreLibrary(), (library, previous) => {
  for (const [id, calculation] of Object.entries(library))
    if (calculation !== previous[id]) storage.set(PREFIX + id, JSON.stringify(calculation))
  for (const id of Object.keys(previous)) if (!library[id]) storage.remove(PREFIX + id)
})

export const saveCalculation = (name: string, client: string): void => {
  const saved = saveToLibrary(libraryStore.get(), calculatorStore.get(), {
    name,
    client,
    now: new Date(),
    newId: randomUUID,
  })
  libraryStore.update(() => saved.library)
  calculatorStore.update(() => saved.state)
}

export const openCalculation = (id: string): void => {
  const calculation = libraryStore.get()[id]
  if (!calculation) return
  const { name, client, tape } = calculation
  calculatorStore.update((state) =>
    open(state, calculatorSettings(settingsStore.get()), tape, { id, name, client, saved: tape }),
  )
}

/** The open tape becomes unsaved. */
export const deleteCalculation = (id: string): void => {
  libraryStore.update((library) => removeFromLibrary(library, id))
  calculatorStore.update((state) =>
    state.document?.id === id ? { ...state, document: null } : state,
  )
}
