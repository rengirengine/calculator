import { useCallback, useEffect, useState } from 'react'
import type { Calculate } from '../api'
import { initial, press, settle, type Key, type State } from './machine'

/**
 * This React hook stores the calculator state and sends the API requests. It
 * returns the state and a function that applies a key press.
 *
 * When `state.pending` contains a new calculation, the hook calls `calculate`
 * and passes the outcome to `settle`. If the pending calculation changes or the
 * component unmounts before the outcome arrives, the hook aborts the request.
 * Outcomes that arrive after the abort are ignored.
 */
export const useCalculator = (calculate: Calculate): readonly [State, (key: Key) => void] => {
  const [state, setState] = useState(initial)
  const calculation = state.pending?.calculation

  useEffect(() => {
    if (!calculation) return
    const request = new AbortController()
    void calculate(calculation, request.signal).then((outcome) => {
      if (!request.signal.aborted) setState((current) => settle(current, calculation, outcome))
    })
    return () => request.abort()
  }, [calculate, calculation])

  const pressKey = useCallback((key: Key) => setState((current) => press(current, key)), [])

  return [state, pressKey]
}
