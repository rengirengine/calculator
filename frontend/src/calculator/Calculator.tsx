import type { Calculate } from '../api'
import { Display } from './Display'
import { History } from './History'
import { Keypad } from './Keypad'
import { useCalculator } from './useCalculator'
import { useKeyboard } from './useKeyboard'

type Props = {
  /** Sends a calculation to the API and returns the outcome. The tests pass a fake function. */
  readonly calculate: Calculate
}

export const Calculator = ({ calculate }: Props) => {
  const [state, press] = useCalculator(calculate)
  const held = useKeyboard(press)

  return (
    <main className="sheet">
      <h1 className="visually-hidden">Calculator</h1>
      <div className="calculator">
        <Display state={state} />
        <Keypad held={held} onPress={press} />
      </div>
      <History lines={state.history} onRecall={(line) => press({ kind: 'recall', line })} />
    </main>
  )
}
