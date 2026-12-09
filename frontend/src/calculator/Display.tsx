import type { CSSProperties } from 'react'
import { caption, readout } from './format'
import { fit } from './fit'
import type { State } from './machine'

type Props = { readonly state: State }

/**
 * Renders the display, which has one line for the caption and one for the
 * number.
 *
 * The caption contains the calculation in progress or, after a failed
 * calculation, the error message. The error message has `role="alert"` so
 * that screen readers announce it.
 *
 * `aria-busy` is true while a calculation is pending. If the calculation is
 * pending for longer than 300 milliseconds, the number is drawn in a lighter
 * color, as defined in styles.css.
 *
 * The custom properties `--size` and `--stretch` contain the font size and the
 * glyph width that `fit` returns for the number. In styles.css, `font-size` and
 * `font-stretch` are calculated from these properties.
 */
export const Display = ({ state }: Props) => {
  const number = readout(state)
  const { size, stretch } = fit(number)

  return (
    <section
      className="display"
      aria-label="Display"
      aria-busy={state.pending !== null}
      data-error={state.error !== null}
    >
      {state.error === null ? (
        <p className="caption">{caption(state)}</p>
      ) : (
        <p className="caption" role="alert">
          {state.error}
        </p>
      )}
      <div className="readout">
        <output style={{ '--size': size, '--stretch': stretch } as CSSProperties}>{number}</output>
      </div>
    </section>
  )
}
