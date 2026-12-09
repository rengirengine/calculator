import { expression, formatNumber } from './format'
import { keepFocus } from './keepFocus'
import type { Line } from './machine'

type Props = {
  /** Contains the completed calculations, with the newest first. */
  readonly lines: readonly Line[]
  /** This function is called with the history item that the user selected. */
  readonly onRecall: (line: Line) => void
}

export const History = ({ lines, onRecall }: Props) => (
  <section className="history" aria-labelledby="history-heading">
    <h2 id="history-heading">History</h2>
    {lines.length === 0 ? (
      <p className="history-empty">
        Your results are listed here. Select one to use it in the next calculation.
      </p>
    ) : (
      <ol>
        {lines.map((line, index) => {
          const calculation = expression(line.calculation)
          const result = formatNumber(line.result)
          return (
            // The array index can be the React key because the list items do
            // not have component state. When the list changes, React updates
            // only the text of the existing elements.
            <li key={index}>
              <button
                type="button"
                aria-label={`${calculation} = ${result}`}
                onMouseDown={keepFocus}
                onClick={() => onRecall(line)}
              >
                <span className="history-expression">{calculation}</span>
                <span className="history-result">{result}</span>
              </button>
            </li>
          )
        })}
      </ol>
    )}
    <p className="history-hint">
      You can also type. Press <kbd>R</kbd> for a square root, <kbd>^</kbd> for a power and{' '}
      <kbd>Esc</kbd> to clear.
    </p>
  </section>
)
