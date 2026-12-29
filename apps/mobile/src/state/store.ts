import { useSyncExternalStore } from 'react'

export type Store<State> = {
  readonly get: () => State
  readonly update: (change: (state: State) => State) => void
  readonly subscribe: (listener: () => void) => () => void
}

/** `onChange` runs after every change, for example to save the state. */
export const createStore = <State>(
  initial: State,
  onChange: (state: State, previous: State) => void = () => undefined,
): Store<State> => {
  let state = initial
  const listeners = new Set<() => void>()
  return {
    get: () => state,
    update: (change) => {
      const previous = state
      state = change(previous)
      if (state === previous) return
      onChange(state, previous)
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const useStore = <State>(store: Store<State>): State =>
  useSyncExternalStore(store.subscribe, store.get, store.get)
